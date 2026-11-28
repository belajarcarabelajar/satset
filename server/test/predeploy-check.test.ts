// The deploy guard must stop a deploy before it reaches Cloudflare when the local setup is a fork's
// placeholder or the production Pages project lacks the creator secret. Wrangler is a stub here: no network.
import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPT = join(ROOT, "scripts", "predeploy-check.sh");
const FAKE_ID = "11111111-1111-1111-1111-111111111111";
const PLACEHOLDER = "00000000-0000-0000-0000-000000000000";
const dirs: string[] = [];

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "predeploy-check-"));
  dirs.push(d);
  return d;
}

function tomlWith(idLine: string | null): string {
  return [
    'name = "satset-notetaking"',
    'compatibility_date = "2026-02-15"',
    "[[d1_databases]]",
    'binding = "DB"',
    'database_name = "satset-notetaking-db"',
    ...(idLine === null ? [] : [idLine]),
    "",
  ].join("\n");
}

// The stub answers only the exact secret-list call the guard is meant to make.
function stubWrangler(body: { exit: number; stdout: string }): string {
  const d = tempDir();
  const path = join(d, "wrangler-stub.sh");
  writeFileSync(
    path,
    [
      "#!/usr/bin/env bash",
      'if [ "$*" != "pages secret list --project-name satset-notetaking" ]; then echo "unexpected args: $*" >&2; exit 97; fi',
      `printf '%s\\n' ${JSON.stringify(body.stdout)}`,
      `exit ${body.exit}`,
      "",
    ].join("\n"),
  );
  chmodSync(path, 0o755);
  return path;
}

const LISTED = "The project satset-notetaking has access to the following secrets:\n  - CREATOR_USER_ID: Value Encrypted\n  - OTHER_SECRET: Value Encrypted";

function run(root: string, wrangler: string) {
  const r = Bun.spawnSync(["bash", SCRIPT, "--root", root], {
    env: { ...process.env, WRANGLER_CMD: wrangler },
    stdin: "ignore",
  });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

function rootWith(toml: string | null): string {
  const d = tempDir();
  if (toml !== null) writeFileSync(join(d, "wrangler.toml"), toml);
  return d;
}

describe("predeploy-check", () => {
  test("fails when wrangler.toml is missing", () => {
    const r = run(rootWith(null), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.code).toBe(1);
    expect(r.err).toContain("wrangler.toml");
    expect(r.err).toMatch(/not found|missing/i);
  });

  test("fails when wrangler.toml has no database_id", () => {
    const r = run(rootWith(tomlWith(null)), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.code).toBe(1);
    expect(r.err).toContain("database_id");
  });

  test("fails on the all-zero placeholder database_id", () => {
    const r = run(rootWith(tomlWith(`database_id = "${PLACEHOLDER}"`)), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/placeholder/i);
  });

  test("fails closed when the wrangler secret list command fails", () => {
    const r = run(rootWith(tomlWith(`database_id = "${FAKE_ID}"`)), stubWrangler({ exit: 1, stdout: "Not logged in." }));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/secret list/i);
  });

  test("fails when the Pages project does not list CREATOR_USER_ID", () => {
    const r = run(
      rootWith(tomlWith(`database_id = "${FAKE_ID}"`)),
      stubWrangler({ exit: 0, stdout: "  - OTHER_SECRET: Value Encrypted\n  - CREATOR_USER_ID_OLD: Value Encrypted" }),
    );
    expect(r.code).toBe(1);
    expect(r.err).toContain("CREATOR_USER_ID");
  });

  test("passes with a real id and the creator secret listed", () => {
    const r = run(rootWith(tomlWith(`database_id = "${FAKE_ID}"`)), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe("predeploy-check: ok");
  });

  test("never prints the database id, on success or failure", () => {
    const ok = run(rootWith(tomlWith(`database_id = "${FAKE_ID}"`)), stubWrangler({ exit: 0, stdout: LISTED }));
    const bad = run(rootWith(tomlWith(`database_id = "${FAKE_ID}"`)), stubWrangler({ exit: 0, stdout: "" }));
    for (const r of [ok, bad]) expect(r.out + r.err).not.toContain(FAKE_ID);
  });

  // TOML allows literal strings, padding and trailing comments; each form must still be parsed.
  test.each([
    ["single-quoted", `database_id = '${PLACEHOLDER}'`],
    ["padded with a trailing comment", `  database_id   =   "${PLACEHOLDER}"   # set your own id`],
    ["single-quoted with a trailing comment", `database_id='${PLACEHOLDER}'# set your own id`],
    ["spaces inside the quotes", `database_id = " ${PLACEHOLDER} "`],
    ["unquoted with a trailing comment", `database_id = ${PLACEHOLDER}#x`],
  ])("fails on the placeholder written %s", (_form, line) => {
    const r = run(rootWith(tomlWith(line)), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/placeholder/i);
  });

  test.each([
    ["single-quoted", `database_id = '${FAKE_ID}'`],
    ["padded with a trailing comment", `  database_id   =   "${FAKE_ID}"   # production`],
    ["single-quoted with a trailing comment", `database_id='${FAKE_ID}'# production`],
  ])("passes with a real id written %s", (_form, line) => {
    const r = run(rootWith(tomlWith(line)), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toContain(FAKE_ID);
  });

  test("fails when any of several database_id lines is the placeholder", () => {
    const toml = tomlWith(`database_id = "${FAKE_ID}"`) + `[[d1_databases]]\nbinding = "DB2"\ndatabase_id = '${PLACEHOLDER}'\n`;
    const r = run(rootWith(toml), stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/placeholder/i);
  });

  test("rejects an unknown argument", () => {
    const r = Bun.spawnSync(["bash", SCRIPT, "--bogus"], { stdin: "ignore" });
    expect(r.exitCode).toBe(1);
  });
});

describe("wrangler.example.toml", () => {
  const example = readFileSync(join(ROOT, "wrangler.example.toml"), "utf8");

  test("carries the all-zero placeholder id and tells contributors to copy it", () => {
    expect(example).toContain(`database_id = "${PLACEHOLDER}"`);
    expect(example).toMatch(/^#.*\b(copy|cp)\b.*wrangler\.toml/im);
  });

  test("keeps the production bindings and runtime date", () => {
    expect(example).toContain('name = "satset-notetaking"');
    expect(example).toContain('pages_build_output_dir = "dist"');
    expect(example).toContain('compatibility_date = "2026-02-15"');
    expect(example).toMatch(/\[\[d1_databases\]\]\s*\nbinding = "DB"\ndatabase_name = "satset-notetaking-db"/);
    expect(example).toMatch(/\[ai\]\s*\nbinding = "AI"/);
  });

  test("is refused by predeploy-check as a placeholder", () => {
    const d = rootWith(example);
    const r = run(d, stubWrangler({ exit: 0, stdout: LISTED }));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/placeholder/i);
  });
});
