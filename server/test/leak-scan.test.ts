// leak-scan guards the public tree against personal data and private paths (AC-1).
import { afterEach, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scan, type Allow, type Finding } from "../../scripts/leak-scan";

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPT = join(ROOT, "scripts", "leak-scan.ts");
const FIXTURES = join(import.meta.dir, "fixtures", "leak-scan");
const ALLOW = JSON.parse(readFileSync(join(ROOT, "scripts", "leak-scan.allow.json"), "utf8")) as Allow;
const EMPTY: Allow = { values: {}, paths: {}, reasons: {} };

// Planted values are built at runtime or read from the fixture, so this file itself stays clean in the repository run.
const b64url = (s: string) => btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const PLANTED_JWT = [b64url('{"alg":"HS256","typ":"JWT"}'), b64url('{"sub":"planted-fixture"}'), b64url("planted-signature")].join(".");
const PLANTED_KEY_HEADER = ["-----BEGIN", "PRIVATE KEY-----"].join(" ");
const PUBLIC_IP = [8, 8, 8, 8].join(".");
const repoUrl = (name: string) => ["https:/", "github.com", "belajarcarabelajar", name].join("/");
// Every remote form of a repository: SSH, ssh:// URL, REST API and raw content hosts.
const repoForms = (name: string) => {
  const at = ["git", "github.com"].join("@");
  const slug = ["belajarcarabelajar", name].join("/");
  return [
    `${at}:${slug}.git`,
    `ssh://${at}/${slug}.git`,
    ["https:/", "api.github.com", "repos", slug, "pulls", "42"].join("/"),
    ["https:/", "raw.githubusercontent.com", slug, "main", "README.md"].join("/"),
  ];
};
const mixedCase = (s: string) => [...s].map((c, i) => (i % 2 ? c.toUpperCase() : c)).join("");
const SHA40 = Array.from({ length: 40 }, (_, i) => "0123456789abcdef"[(i * 7 + 3) % 16]).join("");
const planted = (label: string) =>
  readFileSync(join(FIXTURES, "planted.txt"), "utf8")
    .split("\n")
    .find((l) => l.startsWith(`${label}: `))!
    .slice(label.length + 2);

const dirs: string[] = [];
function tempTree(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "leak-scan-"));
  dirs.push(dir);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}
function withFixture(name: string, extra: Record<string, string> = {}): string {
  const dir = tempTree(extra);
  copyFileSync(join(FIXTURES, name), join(dir, name));
  return dir;
}
function cli(...args: string[]) {
  const r = Bun.spawnSync(["bun", SCRIPT, ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
}
const rules = (fs: Finding[]) => fs.map((f) => f.rule);

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("leak-scan rules", () => {
  test.each([
    ["email", 2],
    ["id-phone", 3],
    ["ipv4-public", 4],
    ["ipv6-global", 5],
    ["uuid", 6],
  ])("flags the planted %s on its fixture line", (rule, line) => {
    const findings = scan(withFixture("planted.txt"), ALLOW);
    expect(findings).toContainEqual(expect.objectContaining({ path: "planted.txt", rule, line }));
  });

  test("flags a JWT", () => {
    const findings = scan(tempTree({ "a.ts": `const t = "${PLANTED_JWT}";\n` }), ALLOW);
    expect(findings).toEqual([{ path: "a.ts", line: 1, rule: "jwt", value: PLANTED_JWT }]);
  });

  test("flags a private-key header", () => {
    const findings = scan(tempTree({ "k.pem": `x\n${PLANTED_KEY_HEADER}\nabc\n` }), ALLOW);
    expect(findings).toContainEqual(expect.objectContaining({ path: "k.pem", line: 2, rule: "private-key" }));
  });

  test.each([
    "00000000-0000-0000-0000-000000000000",
    "00000000-0000-4000-8000-00000000c001",
    "11111111-1111-1111-1111-111111111111",
    "FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF",
  ])("skips the obviously synthetic uuid %s without an allowlist", (id) => {
    expect(scan(tempTree({ "a.ts": `const id = "${id}";\n` }), EMPTY)).toEqual([]);
  });

  test("still flags a random-looking uuid without an allowlist", () => {
    const findings = scan(withFixture("planted.txt"), EMPTY);
    expect(findings).toContainEqual({ path: "planted.txt", line: 6, rule: "uuid", value: planted("user") });
  });

  test.each([
    ["satset-notetaking", "/pull/42"],
    ["satset-notetaking", "/compare/v2.7.0...v2.8.0"],
    ["satset-archive", "/releases/tag/v1.0.0"],
  ])("flags a link to the private repository %s%s", (name, rest) => {
    const url = repoUrl(name) + rest;
    const findings = scan(tempTree({ "docs/a.md": `see [it](${url}).\n`, "src/b.ts": `const u = "${url}";\n` }), EMPTY);
    expect(findings).toEqual([
      { path: "docs/a.md", line: 1, rule: "private-repo-url", value: url },
      { path: "src/b.ts", line: 1, rule: "private-repo-url", value: url },
    ]);
  });

  test.each(["satset-notetaking", "satset-archive"].flatMap((name) => repoForms(name)))(
    "flags the private repository remote %s",
    (url) => {
      const findings = scan(tempTree({ "docs/a.md": `run \`git clone ${url}\`.\n`, "src/b.ts": `const u = "${url}";\n` }), EMPTY);
      expect(findings).toContainEqual({ path: "docs/a.md", line: 1, rule: "private-repo-url", value: url });
      expect(findings).toContainEqual({ path: "src/b.ts", line: 1, rule: "private-repo-url", value: url });
    },
  );

  test.each(["satset", "satset-obsidian-sync"].flatMap((name) => [repoUrl(name), ...repoForms(name)]))(
    "does not flag the public repository remote %s",
    (url) => {
      const findings = scan(tempTree({ "README.md": `clone ${url} now.\n` }), EMPTY);
      expect(rules(findings)).not.toContain("private-repo-url");
    },
  );

  test("does not flag the public repository url", () => {
    const md = `[pr](${repoUrl("satset")}/pull/1) and ${repoUrl("satset")}.\n`;
    expect(scan(tempTree({ "README.md": md }), EMPTY)).toEqual([]);
  });

  test("flags a standalone commit sha in a Markdown file", () => {
    const findings = scan(tempTree({ "CHANGELOG.md": `- fix (${SHA40})\n` }), EMPTY);
    expect(findings).toEqual([{ path: "CHANGELOG.md", line: 1, rule: "commit-sha", value: SHA40 }]);
  });

  test.each([
    ["uppercase", "CHANGELOG.md", SHA40.toUpperCase()],
    ["mixed-case", "CHANGELOG.md", mixedCase(SHA40)],
    ["lowercase MDX", "docs/page.mdx", SHA40],
    ["uppercase MDX", "docs/page.mdx", SHA40.toUpperCase()],
  ])("flags a standalone %s commit sha in %s", (_label, path, sha) => {
    const findings = scan(tempTree({ [path]: `- fix (${sha})\n` }), EMPTY);
    expect(findings).toEqual([{ path, line: 1, rule: "commit-sha", value: sha }]);
  });

  test("does not flag an uppercase sha pin in a workflow or an uppercase 64-hex string in Markdown or MDX", () => {
    const upper = SHA40.toUpperCase();
    const tree = tempTree({
      ".github/workflows/ci.yml": `      - uses: actions/checkout@${upper} # v4\n`,
      "docs/hash.md": `sha256: ${upper}${upper.slice(0, 24)}\n`,
      "docs/hash.mdx": `sha256: ${mixedCase(SHA40 + SHA40.slice(0, 24))}\n`,
    });
    expect(scan(tree, EMPTY)).toEqual([]);
  });

  test("does not flag a commit sha outside Markdown or a longer hex string in Markdown", () => {
    const tree = tempTree({
      ".github/workflows/ci.yml": `      - uses: actions/checkout@${SHA40} # v4\n`,
      "docs/hash.md": `sha256: ${SHA40}${SHA40.slice(0, 24)}\n`,
    });
    expect(scan(tree, EMPTY)).toEqual([]);
  });

  test("accepts reserved-domain mail, private, loopback and documentation addresses and allowlisted ids", () => {
    expect(scan(withFixture("clean.txt"), ALLOW)).toEqual([]);
  });

  test("an exact allowlist value suppresses only that value", () => {
    const dir = withFixture("planted.txt");
    const allow: Allow = { values: { "ipv4-public": [PUBLIC_IP] }, paths: {}, reasons: { "ipv4-public": { [PUBLIC_IP]: "test" } } };
    expect(rules(scan(dir, allow))).not.toContain("ipv4-public");
    expect(rules(scan(dir, allow))).toContain("email");
  });

  test("a path glob in the allowlist suppresses findings under it", () => {
    const dir = tempTree({ "keep/a.txt": `${PUBLIC_IP}\n`, "other/a.txt": `${PUBLIC_IP}\n` });
    const allow: Allow = { values: {}, paths: { "*": ["keep/**"] }, reasons: { "*": { "keep/**": "test" } } };
    expect(scan(dir, allow).map((f) => f.path)).toEqual(["other/a.txt"]);
  });
});

describe("leak-scan denied paths", () => {
  test.each([
    ".git-rewrite/map/abc",
    ".agent/AGENTS.md",
    ".agents/workflows/x.md",
    "MEMORY.md",
    "docs/code-plan/plans/p.md",
    "tasks/todo.md",
    "scratch/probe.ts",
    "drafts/post.md",
    ".lighthouseci/flags.json",
    "wrangler.toml",
    ".env",
    "apps/web/.env",
    ".dev.vars",
    "docs/archive/fix.sql",
    "apps/web/tsconfig.app.tsbuildinfo",
    ".gitmodules",
  ])("flags %s", (path) => {
    const findings = scan(tempTree({ [path]: "nothing sensitive\n" }), EMPTY);
    expect(findings).toContainEqual(expect.objectContaining({ path, rule: "denied-path" }));
  });

  test.each(["migrations/0001_init.sql", "server/test/prod-schema.sql", ".env.example", "docs/MEMORY-notes.md"])(
    "allows %s",
    (path) => {
      expect(scan(tempTree({ [path]: "nothing sensitive\n" }), EMPTY)).toEqual([]);
    },
  );
});

describe("leak-scan file selection", () => {
  test("skips binary files and bun.lock", () => {
    const dir = tempTree({ "bun.lock": `${PUBLIC_IP}\n`, "img.png": `\u0000\u0001 ${PUBLIC_IP}\n` });
    expect(scan(dir, EMPTY)).toEqual([]);
  });

  test("in a git repository only tracked files are scanned", () => {
    const dir = tempTree({ "tracked.txt": `${PUBLIC_IP}\n`, "untracked.txt": `${PUBLIC_IP}\n` });
    const git = (...a: string[]) => Bun.spawnSync(["git", "-C", dir, ...a], { stdin: "ignore" }).exitCode;
    expect(git("init", "-q")).toBe(0);
    expect(git("add", "tracked.txt")).toBe(0);
    expect(scan(dir, EMPTY).map((f) => f.path)).toEqual(["tracked.txt"]);
  });
});

describe("leak-scan CLI", () => {
  test("exits 1 on planted values and prints path, line and rule with the value redacted", () => {
    const { code, out } = cli("--root", withFixture("planted.txt"));
    expect(code).toBe(1);
    expect(out).toContain("planted.txt:4 ipv4-public");
    expect(out).not.toContain(planted("contact"));
    expect(out).not.toContain(planted("user"));
    expect(planted("user")).toHaveLength(36);
  });

  test("exits 0 on a tree with only allowlisted values", () => {
    expect(cli("--root", withFixture("clean.txt")).code).toBe(0);
  });

  test("exits 2 on an unknown flag", () => {
    expect(cli("--nope").code).toBe(2);
  });

  test("--list also shows allowlisted matches without changing the exit code", () => {
    const { code, out } = cli("--list", "--root", withFixture("clean.txt"));
    expect(code).toBe(0);
    expect(out).toMatch(/clean\.txt:5 uuid \S+ allowed/);
  });
});

describe("repository allowlist", () => {
  test("every value and path entry has a one-line reason", () => {
    for (const kind of ["values", "paths"] as const) {
      for (const [rule, entries] of Object.entries(ALLOW[kind])) {
        for (const entry of entries) {
          const reason = ALLOW.reasons[rule]?.[entry];
          expect({ rule, entry, ok: typeof reason === "string" && reason.trim().length > 0 && !reason.includes("\n") }).toEqual({ rule, entry, ok: true });
        }
      }
    }
  });

  test("the scanner's own files raise nothing at their repository paths", () => {
    const own = ["scripts/leak-scan.ts", "scripts/leak-scan.allow.json", "server/test/leak-scan.test.ts", "server/test/fixtures/leak-scan/planted.txt", "server/test/fixtures/leak-scan/clean.txt"];
    const dir = tempTree(Object.fromEntries(own.map((p) => [p, readFileSync(join(ROOT, p), "utf8")])));
    expect(scan(dir, ALLOW)).toEqual([]);
  });
});
