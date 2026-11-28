#!/usr/bin/env bun
// Scans the tracked tree for personal data and private paths before the repository is published.
// Usage: bun scripts/leak-scan.ts [--root <dir>] [--list]
// Exit: 0 clean, 1 findings, 2 usage error. --list also prints allowlisted matches for review.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export type Finding = { path: string; line: number; rule: string; value: string };
export type Allow = {
  values: Record<string, string[]>;
  paths: Record<string, string[]>;
  reasons: Record<string, Record<string, string>>;
};
type Match = Finding & { allowed?: string };

// RFC 2606 and RFC 6761 names cannot belong to a person; GitHub noreply addresses exist to hide one.
const SAFE_MAIL_DOMAIN = /(^|\.)(example\.(com|org|net)|example|invalid|test|localhost|users\.noreply\.github\.com)$/i;

function ipv4IsPublic(ip: string): boolean {
  const o = ip.split(".").map(Number);
  if (o.some((n) => n > 255)) return false;
  const [a, b, c] = o;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if ((a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) return false;
  return true;
}

function ipv6IsGlobal(ip: string): boolean {
  const halves = ip.split("::");
  if (halves.length > 2) return false;
  const groups = ip.split(":").filter((g) => g !== "");
  if (groups.some((g) => g.length > 4)) return false;
  // Without "::" only a full 8-group address counts, so clock times like 2024:12:01 stay out.
  if (halves.length === 1 ? groups.length !== 8 : groups.length < 2 || groups.length > 7) return false;
  const first = parseInt(groups[0], 16);
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2001 && parseInt(groups[1], 16) === 0xdb8) return false;
  return true;
}

function phoneDigitsOk(v: string): boolean {
  const d = v.replace(/\D/g, "").replace(/^62/, "0");
  return d.length >= 10 && d.length <= 13;
}

// Real ids are random; a zero prefix or one repeated digit marks a hand-written test or seed id.
function uuidIsSynthetic(v: string): boolean {
  return v.startsWith("00000000-0000-") || /^([0-9a-f])\1{7}(-\1{4}){3}-\1{12}$/i.test(v);
}

// only: a glob limiting the rule to some files.
const RULES: { rule: string; re: RegExp; keep?: (v: string) => boolean; fold?: boolean; only?: string }[] = [
  {
    rule: "email",
    re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
    keep: (v) => !SAFE_MAIL_DOMAIN.test(v.split("@").pop()!),
    fold: true,
  },
  { rule: "id-phone", re: /(?<![\w.+])(?:\+62[\s.-]?|0)8\d{2}[\s.-]?\d{3,4}[\s.-]?\d{2,5}(?!\d)/g, keep: phoneDigitsOk },
  { rule: "ipv4-public", re: /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.]*\d)/g, keep: ipv4IsPublic },
  { rule: "ipv6-global", re: /(?<![\w:.])[0-9A-Fa-f]{4}(?::[0-9A-Fa-f]{0,4}){2,7}(?![\w:])/g, keep: ipv6IsGlobal },
  { rule: "uuid", re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, keep: (v) => !uuidIsSynthetic(v), fold: true },
  { rule: "jwt", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g },
  { rule: "private-key", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g },
  // The private repository's old and future names; the public repository is plain "satset".
  {
    rule: "private-repo-url",
    re: /(?:(?:https?:\/\/)?(?:www\.)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/]|(?:https?:\/\/)?api\.github\.com\/repos\/|(?:https?:\/\/)?raw\.githubusercontent\.com\/)belajarcarabelajar\/satset-(?:notetaking|archive)(?![A-Za-z0-9_])(?:[^\s)"'<>\]`]*[^\s)"'<>\]`.,;:!?])?/gi,
  },
  // Workflow files pin actions by commit SHA on purpose, so only prose is checked.
  { rule: "commit-sha", re: /(?<![0-9A-Za-z])[0-9a-f]{40}(?![0-9A-Za-z])/gi, only: "**/*.{md,mdx}" },
];

const DENIED = [
  ".git-rewrite/**",
  ".agent/**",
  ".agents/**",
  "**/MEMORY.md",
  "docs/code-plan/**",
  "tasks/**",
  "scratch/**",
  "drafts/**",
  ".lighthouseci/**",
  "**/wrangler.toml",
  "**/.env",
  "**/.dev.vars",
  "**/*.tsbuildinfo",
  ".gitmodules",
];
const SQL_OK = ["migrations/**", "server/test/**"];

const glob = (pattern: string, path: string) => new Bun.Glob(pattern).match(path);

function listFiles(root: string): string[] {
  if (existsSync(join(root, ".git"))) {
    const r = Bun.spawnSync(["git", "-C", root, "ls-files", "-z"], { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(`git ls-files failed in ${root}`);
    return r.stdout.toString().split("\0").filter(Boolean);
  }
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(relative(root, p).split(sep).join("/"));
    }
  };
  walk(root);
  return out.sort();
}

function allowedBy(allow: Allow, rule: string, path: string, value: string, fold: boolean): string | undefined {
  for (const key of [rule, "*"]) {
    const g = (allow.paths[key] ?? []).find((p) => glob(p, path));
    if (g) return allow.reasons[key]?.[g] ?? "path allowlisted";
  }
  const norm = fold ? value.toLowerCase() : value;
  const v = (allow.values[rule] ?? []).find((x) => (fold ? x.toLowerCase() : x) === norm);
  return v === undefined ? undefined : (allow.reasons[rule]?.[v] ?? "value allowlisted");
}

function matchAll(root: string, allow: Allow): Match[] {
  const out: Match[] = [];
  for (const path of listFiles(root)) {
    const abs = join(root, path);
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    const denied = DENIED.find((g) => glob(g, path)) ?? (glob("**/*.sql", path) && !SQL_OK.some((g) => glob(g, path)) ? "**/*.sql" : undefined);
    if (denied) out.push({ path, line: 0, rule: "denied-path", value: denied, allowed: allowedBy(allow, "denied-path", path, denied, false) });
    if (path === "bun.lock" || path.endsWith("/bun.lock")) continue;
    const buf = readFileSync(abs);
    if (buf.subarray(0, 8000).includes(0)) continue;
    const lines = buf.toString("utf8").split("\n");
    const rules = RULES.filter((r) => !r.only || glob(r.only, path));
    lines.forEach((text, i) => {
      for (const { rule, re, keep, fold } of rules) {
        for (const m of text.matchAll(re)) {
          if (keep && !keep(m[0])) continue;
          out.push({ path, line: i + 1, rule, value: m[0], allowed: allowedBy(allow, rule, path, m[0], fold ?? false) });
        }
      }
    });
  }
  return out;
}

export function scan(root: string, allow: Allow): Finding[] {
  return matchAll(root, allow)
    .filter((m) => m.allowed === undefined)
    .map(({ path, line, rule, value }) => ({ path, line, rule, value }));
}

const redact = (f: Finding) => (f.rule === "denied-path" ? f.value : `${f.value.slice(0, 4)}***`);

function main(argv: string[]): number {
  let root = process.cwd();
  let list = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--list") list = true;
    else if (a === "--root" && argv[i + 1]) root = argv[++i];
    else {
      console.error(`leak-scan: unknown argument ${a}\nusage: bun scripts/leak-scan.ts [--root <dir>] [--list]`);
      return 2;
    }
  }
  const allow = JSON.parse(readFileSync(join(import.meta.dir, "leak-scan.allow.json"), "utf8")) as Allow;
  const matches = matchAll(root, allow);
  let failures = 0;
  for (const m of matches) {
    if (m.allowed === undefined) {
      failures++;
      console.log(`${m.path}:${m.line} ${m.rule} ${redact(m)}`);
    } else if (list) {
      console.log(`${m.path}:${m.line} ${m.rule} ${redact(m)} allowed (${m.allowed})`);
    }
  }
  console.log(failures ? `leak-scan: ${failures} finding(s)` : "leak-scan: clean");
  return failures ? 1 : 0;
}

if (import.meta.main) process.exit(main(Bun.argv.slice(2)));
