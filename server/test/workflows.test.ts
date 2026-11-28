// Public CI rules (AC-6): fork PRs run these workflows, so every action is pinned to a commit,
// tokens stay read-only, and nothing reads a secret.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const WORKFLOWS = join(ROOT, ".github", "workflows");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

type Step = { uses?: string; with?: Record<string, unknown>; run?: string };
type Job = { uses?: string; steps?: Step[]; permissions?: unknown; "timeout-minutes"?: unknown };
type Workflow = { on?: unknown; permissions?: unknown; jobs?: Record<string, Job> };

// Bun's built-in parser follows YAML 1.2, so the `on` key stays a string instead of `true`.
const parse = (text: string) => Bun.YAML.parse(text) as Workflow;

const workflowFiles = readdirSync(WORKFLOWS)
  .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
  .sort();

const usesOf = (wf: Workflow) =>
  Object.values(wf.jobs ?? {}).flatMap((job) => [
    ...(job.uses ? [job.uses] : []),
    ...(job.steps ?? []).flatMap((step) => (step.uses ? [step.uses] : [])),
  ]);

const triggers = (wf: Workflow) => {
  const on = wf.on;
  if (typeof on === "string") return { [on]: null } as Record<string, unknown>;
  if (Array.isArray(on)) return Object.fromEntries(on.map((t) => [t, null])) as Record<string, unknown>;
  return (on ?? {}) as Record<string, unknown>;
};

describe("public CI configuration files", () => {
  test.each([
    ".github/workflows/pr-checks.yml",
    ".github/workflows/lighthouse.yml",
    ".github/workflows/security.yml",
    ".github/workflows/codeql.yml",
    ".github/dependabot.yml",
    ".github/CODEOWNERS",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/ISSUE_TEMPLATE/bug_report.yml",
    ".github/ISSUE_TEMPLATE/feature_request.yml",
    ".github/ISSUE_TEMPLATE/config.yml",
  ])("%s exists", (path) => {
    expect(existsSync(join(ROOT, path))).toBe(true);
  });

  test("dependabot watches bun and github-actions at the root, weekly, grouped", () => {
    const cfg = Bun.YAML.parse(read(".github/dependabot.yml")) as {
      version: number;
      updates: { "package-ecosystem": string; directory: string; schedule: { interval: string }; groups?: unknown }[];
    };
    expect(cfg.version).toBe(2);
    const ecosystems = cfg.updates.map((u) => u["package-ecosystem"]).sort();
    expect(ecosystems).toEqual(["bun", "github-actions"]);
    for (const u of cfg.updates) {
      expect(u.directory).toBe("/");
      expect(u.schedule.interval).toBe("weekly");
      expect(JSON.stringify(u.groups ?? {})).toContain("minor");
    }
  });

  test("CODEOWNERS assigns the whole tree to the owner", () => {
    expect(read(".github/CODEOWNERS")).toMatch(/^\*\s+@belajarcarabelajar\s*$/m);
  });

  test("blank issues are off and security reports go to private vulnerability reporting", () => {
    const cfg = Bun.YAML.parse(read(".github/ISSUE_TEMPLATE/config.yml")) as {
      blank_issues_enabled: boolean;
      contact_links: { url: string }[];
    };
    expect(cfg.blank_issues_enabled).toBe(false);
    expect(cfg.contact_links.map((l) => l.url)).toContain(
      "https://github.com/belajarcarabelajar/satset/security/advisories/new",
    );
  });

  test("the PR template asks for exit codes, a leak-scan, and the AGPL-3.0 note", () => {
    const tpl = read(".github/PULL_REQUEST_TEMPLATE.md");
    expect(tpl).toMatch(/exit code/i);
    expect(tpl).toMatch(/leak-scan/);
    expect(tpl).toMatch(/AGPL-3\.0/);
  });
});

describe.each(workflowFiles)("workflow %s", (name) => {
  const text = readFileSync(join(WORKFLOWS, name), "utf8");
  const wf = parse(text);

  test("pins every remote action to a full commit SHA with a tag comment", () => {
    const remote = usesOf(wf).filter((u) => !u.startsWith("./"));
    for (const u of remote) expect(u).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
    const pinnedLines = text.split("\n").filter((line) => /^\s*-?\s*uses:\s*[^.\s]/.test(line));
    for (const line of pinnedLines) expect(line).toMatch(/@[0-9a-f]{40}\s+#\s*v\d/);
  });

  test("sets top-level permissions", () => {
    expect(wf.permissions).toBeDefined();
  });

  test("gives every job a timeout", () => {
    const jobs = Object.entries(wf.jobs ?? {});
    expect(jobs.length).toBeGreaterThan(0);
    for (const [, job] of jobs) expect(typeof job["timeout-minutes"]).toBe("number");
  });

  test("never triggers on pull_request_target", () => {
    expect(Object.keys(triggers(wf))).not.toContain("pull_request_target");
    expect(text).not.toContain("pull_request_target");
  });

  test("never reads a secret", () => {
    expect(text).not.toMatch(/secrets\./);
  });

  test("every setup-bun step uses Bun 1.4.5", () => {
    for (const job of Object.values(wf.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        if (step.uses?.startsWith("oven-sh/setup-bun@")) expect(String(step.with?.["bun-version"])).toBe("1.4.5");
      }
    }
  });
});

describe("workflow triggers and scopes", () => {
  const load = (name: string) => parse(readFileSync(join(WORKFLOWS, name), "utf8"));

  test.each(["pr-checks.yml", "lighthouse.yml", "security.yml", "codeql.yml"])(
    "%s runs on pull requests and pushes to main",
    (name) => {
      const on = triggers(load(name)) as Record<string, { branches?: string[] } | null>;
      expect(on.pull_request?.branches).toContain("main");
      expect(on.push?.branches).toContain("main");
    },
  );

  test.each(["security.yml", "codeql.yml"])("%s also runs on a weekly schedule", (name) => {
    const on = triggers(load(name)) as { schedule?: { cron: string }[] };
    expect(on.schedule?.length).toBeGreaterThan(0);
  });

  test("top-level permissions are contents: read everywhere", () => {
    for (const name of workflowFiles) expect(load(name).permissions).toEqual({ contents: "read" });
  });

  test("CodeQL gets security-events: write only on its analyze job", () => {
    const wf = load("codeql.yml");
    const jobs = Object.values(wf.jobs ?? {});
    expect(jobs.some((j) => JSON.stringify(j.permissions ?? {}).includes('"security-events":"write"'))).toBe(true);
    const codeqlText = readFileSync(join(WORKFLOWS, "codeql.yml"), "utf8");
    expect(codeqlText).toMatch(/languages:\s*javascript-typescript/);
    expect(codeqlText).toMatch(/build-mode:\s*none/);
  });

  test("security workflow verifies downloaded binaries and redacts gitleaks output", () => {
    const sec = readFileSync(join(WORKFLOWS, "security.yml"), "utf8");
    expect(sec).toContain("releases/download/v8.30.1/");
    expect(sec).toContain("releases/download/v1.7.12/");
    expect(sec.match(/sha256sum -c --ignore-missing/g)?.length).toBeGreaterThanOrEqual(2);
    expect(sec).toMatch(/gitleaks git [^\n]*--redact/);
    expect(sec).toMatch(/gitleaks dir [^\n]*--redact/);
    expect(sec).toContain("bun scripts/leak-scan.ts");
  });

  test("pr-checks keeps the typecheck, test, audit, build and lint commands", () => {
    const pr = readFileSync(join(WORKFLOWS, "pr-checks.yml"), "utf8");
    for (const cmd of [
      "bun install --frozen-lockfile",
      "tsc --noEmit -p server/tsconfig.json",
      "tsc --noEmit -p functions/tsconfig.json",
      "bun run test:coverage:ci",
      "bun run test:server",
      "bun scripts/extract-client-calls.ts --check",
      "bun audit --audit-level=high",
      "bun run build",
      "bun run lint",
    ]) {
      expect(pr).toContain(cmd);
    }
  });

  test("lighthouse keeps LHCI_NO_SANDBOX and runs lhci from the lockfile", () => {
    const lh = readFileSync(join(WORKFLOWS, "lighthouse.yml"), "utf8");
    expect(lh).toContain('LHCI_NO_SANDBOX: "true"');
    expect(lh).toContain("bun x lhci autorun");
  });
});
