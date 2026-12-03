// Drives the built CLI (dist/index.js) as a user would. Expected values come from the spec
// (AC-6, inbox endpoint contract) and the published known-answer vector, never from the CLI code.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { lstat, mkdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { b64u, encodePairing, parsePayload, rawFromJwk, unseal } from "@satset/core";
import vector from "../../core/test/vector.json";
import { cleanup, runCli, tempDir } from "./fixtures/run";

const API_KEY = "satset_sk_test_only_not_a_real_key";
const INBOX_PUB = rawFromJwk(vector.recipientPrivateJwk as JsonWebKey);
// Computed independently in the spike for the vector recipient key (see core pairing tests).
const VECTOR_FINGERPRINT = "IZQS-IVGB-G4BO-OZMY-DPS2";

type Seen = { method: string; path: string; auth: string | null; body: { envelope: string; inbox_key_id: string } };

function pairingFor(baseUrl: string, extra: { expires_at?: string | null } = {}): string {
  return encodePairing({ base_url: baseUrl, api_key: API_KEY, inbox_pub: b64u(INBOX_PUB), inbox_key_id: "inbox-key-1", ...extra });
}

const IMPORT_HINT = "Open the bell in the Satset web app to import it as a note.";

async function openEnvelope(envelope: string) {
  const priv = await crypto.subtle.importKey(
    "jwk",
    vector.recipientPrivateJwk as JsonWebKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );
  return parsePayload(await unseal(envelope, priv, INBOX_PUB));
}

/** A local inbox that answers every request with one fixed response and records what it saw. */
function inbox(status: number, body: unknown) {
  const seen: Seen[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      seen.push({
        method: req.method,
        path: new URL(req.url).pathname,
        auth: req.headers.get("authorization"),
        body: await req.json(),
      });
      return Response.json(body, { status });
    },
  });
  return { seen, server, url: `http://127.0.0.1:${server.port}` };
}

async function pairedHome(baseUrl: string) {
  const home = await tempDir();
  const cwd = await tempDir();
  const r = await runCli(["pair", pairingFor(baseUrl)], { home, cwd });
  expect(r.code).toBe(0);
  return { home, cwd };
}

afterAll(cleanup);

// Messages name the full pairing command: someone who ran the CLI through bunx has no satset on PATH.
const PAIR_COMMAND = "bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz satset pair -";

describe("satset pair", () => {
  test("stores the pairing with mode 0600", async () => {
    const { home } = await pairedHome("https://satset.example");
    const st = await stat(join(home, ".config", "satset", "pairing.json"));
    expect(st.mode & 0o777).toBe(0o600);
  });

  test("prints the fingerprint and the base URL", async () => {
    const home = await tempDir();
    const r = await runCli(["pair", pairingFor("https://satset.example")], { home, cwd: home });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain(VECTOR_FINGERPRINT);
    expect(r.stdout).toContain("https://satset.example");
  });

  test("never echoes the API key", async () => {
    const home = await tempDir();
    const r = await runCli(["pair", pairingFor("https://satset.example")], { home, cwd: home });
    expect(r.code).toBe(0);
    expect(r.stdout + r.stderr).not.toContain(API_KEY);
  });

  test("a malformed pairing string exits non-zero with bad_pairing and writes nothing", async () => {
    const home = await tempDir();
    const r = await runCli(["pair", "satset-pair-v1.nope"], { home, cwd: home });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("bad_pairing");
    expect(await Bun.file(join(home, ".config", "satset", "pairing.json")).exists()).toBe(false);
  });

  test("a missing pairing argument with nothing on stdin is a usage error (exit 2)", async () => {
    const home = await tempDir();
    expect((await runCli(["pair"], { home, cwd: home })).code).toBe(2);
  });

  test("pair - reads the pairing string from stdin and stores it", async () => {
    const home = await tempDir();
    const r = await runCli(["pair", "-"], { home, cwd: home, stdin: "  " + pairingFor("https://satset.example") + "\n" });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain(VECTOR_FINGERPRINT);
    const stored = JSON.parse(await readFile(join(home, ".config", "satset", "pairing.json"), "utf8"));
    expect(stored).toEqual({ base_url: "https://satset.example", api_key: API_KEY, inbox_pub: b64u(INBOX_PUB), inbox_key_id: "inbox-key-1" });
  });

  test("pair with no argument reads the pairing string from piped stdin", async () => {
    const home = await tempDir();
    const r = await runCli(["pair"], { home, cwd: home, stdin: pairingFor("https://satset.example") + "\n" });
    expect(r.code).toBe(0);
    const stored = JSON.parse(await readFile(join(home, ".config", "satset", "pairing.json"), "utf8"));
    expect(stored.base_url).toBe("https://satset.example");
    expect(stored.api_key).toBe(API_KEY);
  });

  test("pair - with empty stdin is a usage error (exit 2) and writes nothing", async () => {
    const home = await tempDir();
    const r = await runCli(["pair", "-"], { home, cwd: home, stdin: "\n" });
    expect(r.code).toBe(2);
    expect(await Bun.file(join(home, ".config", "satset", "pairing.json")).exists()).toBe(false);
  });

  test("the help text recommends pair - (stdin) over the argument", async () => {
    const home = await tempDir();
    const r = await runCli(["help"], { home, cwd: home });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("satset pair -");
  });

  test("an http base_url on a public host is refused with an error naming https", async () => {
    const home = await tempDir();
    const r = await runCli(["pair", pairingFor("http://example.com")], { home, cwd: home });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("https");
    expect(await Bun.file(join(home, ".config", "satset", "pairing.json")).exists()).toBe(false);
  });
});

describe("satset status", () => {
  test("paired: prints base URL, key preview, expiry and fingerprint", async () => {
    const { home, cwd } = await pairedHome("https://satset.example");
    const r = await runCli(["status"], { home, cwd });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("https://satset.example");
    expect(r.stdout).toContain("…" + API_KEY.slice(-4));
    expect(r.stdout).toContain("Key expires: not recorded");
    expect(r.stdout).toContain(VECTOR_FINGERPRINT);
    expect(r.stdout).not.toContain(API_KEY);
  });

  test("an ISO expiry in the pairing is shown as Key expires: <ISO>", async () => {
    const home = await tempDir();
    expect((await runCli(["pair", pairingFor("https://satset.example", { expires_at: "2027-02-26T10:00:00.000Z" })], { home, cwd: home })).code).toBe(0);
    const r = await runCli(["status"], { home, cwd: home });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Key expires: 2027-02-26T10:00:00.000Z");
  });

  test("a null expiry is shown as Key expires: never", async () => {
    const home = await tempDir();
    expect((await runCli(["pair", pairingFor("https://satset.example", { expires_at: null })], { home, cwd: home })).code).toBe(0);
    const r = await runCli(["status"], { home, cwd: home });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Key expires: never");
  });

  test("not paired: says so and exits 1", async () => {
    const home = await tempDir();
    const r = await runCli(["status"], { home, cwd: home });
    expect(r.code).toBe(1);
    expect(r.stdout + r.stderr).toContain("Not paired");
    expect(r.stdout + r.stderr).toContain(PAIR_COMMAND);
  });
});

describe("satset save", () => {
  let ok: ReturnType<typeof inbox>;
  beforeAll(() => {
    ok = inbox(201, { id: "inbox-item-42" });
  });
  afterAll(() => ok.server.stop(true));

  test("stdin: sends exactly one POST and prints the id", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    const before = ok.seen.length;
    const r = await runCli(["save"], { home, cwd, stdin: "Rapat tim\nIsi catatan rapat." });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("inbox-item-42");
    expect(ok.seen.length - before).toBe(1);
    const req = ok.seen[ok.seen.length - 1];
    expect(req.method).toBe("POST");
    expect(req.path).toBe("/api/agent/inbox");
    expect(req.auth).toBe("Bearer " + API_KEY);
    expect(req.body.inbox_key_id).toBe("inbox-key-1");
    expect(r.stderr).toContain(IMPORT_HINT);
    expect(r.stderr).not.toMatch(/next\sunlock/i);
  });

  test("stdin: the sealed payload has the first line as title and a cli source", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    const r = await runCli(["save"], { home, cwd, stdin: "Rapat tim\nIsi catatan rapat." });
    expect(r.code).toBe(0);
    const p = await openEnvelope(ok.seen[ok.seen.length - 1].body.envelope);
    expect(p.title).toBe("Rapat tim");
    expect(p.content).toBe("Rapat tim\nIsi catatan rapat.");
    expect(p.labels).toEqual([]);
    expect(p.source).toEqual({ client: "cli", harness: "cli" });
  });

  test("SATSET_HARNESS names the harness in the source", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    const r = await runCli(["save"], { home, cwd, stdin: "x", env: { SATSET_HARNESS: "codex" } });
    expect(r.code).toBe(0);
    const p = await openEnvelope(ok.seen[ok.seen.length - 1].body.envelope);
    expect(p.source).toEqual({ client: "cli", harness: "codex" });
  });

  test("file with --title and --labels", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    await writeFile(join(cwd, "note.md"), "Baris satu\nBaris dua\n");
    const r = await runCli(["save", "--title", "Judul sendiri", "--labels", "kerja, ide", "note.md"], { home, cwd });
    expect(r.code).toBe(0);
    const p = await openEnvelope(ok.seen[ok.seen.length - 1].body.envelope);
    expect(p.title).toBe("Judul sendiri");
    expect(p.content).toBe("Baris satu\nBaris dua\n");
    expect(p.labels).toEqual(["kerja", "ide"]);
  });

  test("the default title is cut to 120 characters", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    const r = await runCli(["save"], { home, cwd, stdin: "a".repeat(200) + "\nrest" });
    expect(r.code).toBe(0);
    const p = await openEnvelope(ok.seen[ok.seen.length - 1].body.envelope);
    expect(p.title).toBe("a".repeat(120));
  });

  test("a server error exits non-zero printing the server code, after one request", async () => {
    const revoked = inbox(401, { error: "API key revoked", code: "key_revoked" });
    try {
      const { home, cwd } = await pairedHome(revoked.url);
      const r = await runCli(["save"], { home, cwd, stdin: "x" });
      expect(r.code).not.toBe(0);
      expect(r.stderr).toContain("key_revoked");
      expect(revoked.seen.length).toBe(1);
    } finally {
      revoked.server.stop(true);
    }
  });

  test("an unreachable server exits non-zero printing network_error", async () => {
    const gone = inbox(201, { id: "never" });
    const url = gone.url;
    gone.server.stop(true);
    const { home, cwd } = await pairedHome(url);
    const r = await runCli(["save"], { home, cwd, stdin: "x" });
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("network_error");
  });

  test("not paired: exits non-zero printing not_paired", async () => {
    const home = await tempDir();
    const r = await runCli(["save"], { home, cwd: home, stdin: "x" });
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("not_paired");
    expect(r.stderr).toContain(PAIR_COMMAND);
  });

  test("empty input is a usage error (exit 2) and sends nothing", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    const before = ok.seen.length;
    const r = await runCli(["save"], { home, cwd, stdin: "  \n" });
    expect(r.code).toBe(2);
    expect(ok.seen.length).toBe(before);
  });

  test("--title without a value is a usage error (exit 2)", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    expect((await runCli(["save", "--title"], { home, cwd, stdin: "x" })).code).toBe(2);
  });

  test("a missing file exits non-zero and sends nothing", async () => {
    const { home, cwd } = await pairedHome(ok.url);
    const before = ok.seen.length;
    const r = await runCli(["save", "does-not-exist.md"], { home, cwd });
    expect(r.code).not.toBe(0);
    expect(ok.seen.length).toBe(before);
  });
});

describe("init through a symlinked config file", () => {
  test("writes to the link target and leaves the link a symlink", async () => {
    const home = await tempDir();
    const cwd = await tempDir();
    const dotfiles = join(home, "dotfiles");
    await mkdir(dotfiles);
    const target = join(dotfiles, "claude.json");
    await writeFile(target, "{}\n");
    await symlink(target, join(home, ".claude.json"));
    const r = await runCli(["init", "claude-code"], { home, cwd });
    expect(r.code).toBe(0);
    expect((await lstat(join(home, ".claude.json"))).isSymbolicLink()).toBe(true);
    const written = JSON.parse(await readFile(target, "utf8"));
    expect(written.mcpServers.satset).toBeDefined();
  });
});

describe("usage", () => {
  test("no command exits 2 and prints usage", async () => {
    const home = await tempDir();
    const r = await runCli([], { home, cwd: home });
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("satset pair");
  });

  test("an unknown command exits 2", async () => {
    const home = await tempDir();
    expect((await runCli(["frobnicate"], { home, cwd: home })).code).toBe(2);
  });

  test("the pairing file stays readable by status after pair (round trip)", async () => {
    const { home } = await pairedHome("https://satset.example");
    const stored = JSON.parse(await readFile(join(home, ".config", "satset", "pairing.json"), "utf8"));
    expect(stored.base_url).toBe("https://satset.example");
  });
});
