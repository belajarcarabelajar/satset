import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "../..");
// sha256 of the canonical GNU AGPL-3.0 text (GitHub licenses API body).
const AGPL_3_0_SHA256 = "8d56b405468aad11f87ab5763f901e276e08d9646ff5c8481b1762b6b789e9ed";

const COMMUNITY_FILES = ["NOTICE", "TRADEMARKS.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md"];
const ROOT_DOCS = ["README.md", "CONTRIBUTING.md", "SECURITY.md", "TRADEMARKS.md", "GLOSSARY.md"];

function trackedTopLevelDocs(): string[] {
  const out = Bun.spawnSync(["git", "ls-files", "-z", "--", ":(glob)docs/*.md"], { cwd: ROOT });
  if (out.exitCode !== 0) throw new Error("git ls-files failed: " + out.stderr.toString());
  return out.stdout.toString().split("\0").filter(Boolean);
}

function stripCode(md: string): string {
  return md.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[^\n]*$/gm, "").replace(/`[^`\n]*`/g, "");
}

function linkTargets(md: string): string[] {
  const text = stripCode(md);
  const targets: string[] = [];
  for (const m of text.matchAll(/!?\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)[^)]*\)/g)) targets.push(m[1]);
  for (const m of text.matchAll(/^\s{0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/gm)) targets.push(m[1]);
  for (const m of text.matchAll(/<(?:a|img|source)\b[^>]*?\s(?:href|src)=["']([^"']+)["']/gi)) targets.push(m[1]);
  return targets.map((t) => t.replace(/^<|>$/g, ""));
}

function isRelative(target: string): boolean {
  return !/^[a-z][a-z0-9+.-]*:/i.test(target) && !target.startsWith("#") && !target.startsWith("//");
}

function brokenLinks(docPath: string): string[] {
  const md = readFileSync(join(ROOT, docPath), "utf8");
  const broken: string[] = [];
  for (const raw of linkTargets(md)) {
    if (!isRelative(raw)) continue;
    const path = decodeURIComponent(raw.split("#")[0].split("?")[0]);
    if (path === "") continue;
    const abs = path.startsWith("/") ? join(ROOT, path) : join(ROOT, dirname(docPath), path);
    if (!existsSync(abs)) broken.push(docPath + " -> " + raw);
  }
  return broken;
}

describe("open-source license and community docs", () => {
  test("LICENSE is the canonical AGPL-3.0 text byte for byte", () => {
    const sha = createHash("sha256").update(readFileSync(join(ROOT, "LICENSE"))).digest("hex");
    expect(sha).toBe(AGPL_3_0_SHA256);
  });

  for (const name of COMMUNITY_FILES) {
    test(`${name} exists and is not empty`, () => {
      const abs = join(ROOT, name);
      expect(existsSync(abs)).toBe(true);
      expect(statSync(abs).size).toBeGreaterThan(0);
    });
  }

  test("link extraction sees inline, image, reference and html links but not code", () => {
    const md = "[a](x.md) ![b](img/y.png#z) [c]: ref.md \n<img src=\"pic.png\">\n`[d](no.md)`\n```\n[e](no2.md)\n```\n";
    expect(linkTargets(md)).toEqual(["x.md", "img/y.png#z", "pic.png"]);
    expect(linkTargets("[r]: ./ref.md")).toEqual(["./ref.md"]);
    expect(linkTargets("1. step\n   ```html\n   <img src=\"${x}\">\n   ```\n")).toEqual([]);
  });

  test("every relative link in the root docs and tracked docs/*.md resolves to a path in the repo", () => {
    const docs = [...ROOT_DOCS.filter((d) => existsSync(join(ROOT, d))), ...trackedTopLevelDocs()];
    const broken = docs.flatMap(brokenLinks);
    expect(broken).toEqual([]);
  });
});
