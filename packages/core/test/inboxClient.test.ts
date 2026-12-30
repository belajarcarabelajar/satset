import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import vector from "./vector.json";
import { b64u, buildPayload, parsePayload, rawFromJwk, saveNote, unseal, type Pairing } from "../src/index";

type Seen = { method: string; path: string; auth: string | null; type: string | null; body: string };
const seen: Seen[] = [];
let reply: () => Response = () => Response.json({ id: "item-1" }, { status: 201 });
let server: ReturnType<typeof Bun.serve>;

beforeAll(() => {
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      seen.push({ method: req.method, path: url.pathname, auth: req.headers.get("authorization"), type: req.headers.get("content-type"), body: await req.text() });
      return reply();
    },
  });
});
afterAll(() => server.stop(true));

const recipientPub = rawFromJwk(vector.recipientPrivateJwk);
const pairing = (): Pairing => ({
  base_url: "http://127.0.0.1:" + server.port + "/",
  api_key: "satset_sk_test_only_not_a_real_key",
  inbox_pub: b64u(recipientPub),
  inbox_key_id: "inbox-key-1",
});
const note = { title: "Judul rahasia agen", content: "Isi catatan yang tidak boleh terlihat server", labels: ["riset"] };
const source = { client: "mcp" as const, harness: "claude-code" };
const reset = (r: () => Response) => {
  seen.length = 0;
  reply = r;
};

describe("saveNote", () => {
  test("sends exactly one POST to <base_url>/api/agent/inbox with the bearer key and a JSON envelope", async () => {
    reset(() => Response.json({ id: "item-1" }, { status: 201 }));
    const result = await saveNote(pairing(), note, source);
    expect(result).toEqual({ ok: true, id: "item-1" });
    expect(seen.length).toBe(1);
    expect(seen[0].method).toBe("POST");
    expect(seen[0].path).toBe("/api/agent/inbox");
    expect(seen[0].auth).toBe("Bearer satset_sk_test_only_not_a_real_key");
    expect(seen[0].type).toContain("application/json");
    const body = JSON.parse(seen[0].body);
    expect(Object.keys(body).sort()).toEqual(["envelope", "inbox_key_id"]);
    expect(body.inbox_key_id).toBe("inbox-key-1");
    expect(body.envelope.startsWith("s1|p256|")).toBe(true);
  });

  test("the server cannot find the title, content or labels in the request body", async () => {
    reset(() => Response.json({ id: "item-2" }, { status: 201 }));
    await saveNote(pairing(), note, source);
    expect(seen[0].body).not.toContain(note.title);
    expect(seen[0].body).not.toContain("Judul");
    expect(seen[0].body).not.toContain(note.content);
    expect(seen[0].body).not.toContain("riset");
  });

  test("the inbox private key opens the posted envelope into a v1 payload with the note and source", async () => {
    reset(() => Response.json({ id: "item-3" }, { status: 201 }));
    await saveNote(pairing(), note, source);
    const priv = await crypto.subtle.importKey("jwk", vector.recipientPrivateJwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
    const payload = parsePayload(await unseal(JSON.parse(seen[0].body).envelope, priv, recipientPub));
    expect(payload.v).toBe(1);
    expect(payload.title).toBe(note.title);
    expect(payload.content).toBe(note.content);
    expect(payload.labels).toEqual(["riset"]);
    expect(payload.source).toEqual({ client: "mcp", harness: "claude-code" });
    expect(Number.isNaN(Date.parse(payload.created_at))).toBe(false);
  });

  test("a 401 with {error, code} maps to {ok:false, status, code}", async () => {
    reset(() => Response.json({ error: "API key revoked", code: "key_revoked" }, { status: 401 }));
    expect(await saveNote(pairing(), note, source)).toEqual({ ok: false, status: 401, code: "key_revoked" });
    expect(seen.length).toBe(1);
  });

  test("a non-JSON error maps to code http_<status>", async () => {
    reset(() => new Response("upstream exploded", { status: 502 }));
    expect(await saveNote(pairing(), note, source)).toEqual({ ok: false, status: 502, code: "http_502" });
  });

  test("a JSON error without a code maps to code http_<status>", async () => {
    reset(() => Response.json({ error: "nope" }, { status: 500 }));
    expect(await saveNote(pairing(), note, source)).toEqual({ ok: false, status: 500, code: "http_500" });
  });

  test("uses the injected fetch instead of the global one", async () => {
    reset(() => Response.json({ id: "unused" }, { status: 201 }));
    const calls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return Response.json({ id: "fake-1" }, { status: 201 });
    }) as typeof fetch;
    expect(await saveNote({ ...pairing(), base_url: "https://satset.example" }, note, source, fake)).toEqual({ ok: true, id: "fake-1" });
    expect(calls).toEqual(["https://satset.example/api/agent/inbox"]);
    expect(seen.length).toBe(0);
  });

  test("a base_url with a very long run of slashes inside it does not stall the client", async () => {
    const calls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return Response.json({ id: "fake-2" }, { status: 201 });
    }) as typeof fetch;
    const base = "https://satset.example" + "/".repeat(100_000) + "x";
    const start = performance.now();
    await saveNote({ ...pairing(), base_url: base + "//" }, note, source, fake);
    expect(performance.now() - start).toBeLessThan(500);
    expect(calls).toEqual([base + "/api/agent/inbox"]);
  }, 60_000);
});

describe("note payload", () => {
  test("buildPayload fills v 1, empty labels and created_at from the given clock", () => {
    const p = buildPayload({ title: "T", content: "C" }, { client: "cli", harness: "codex" }, new Date("2026-11-28T00:00:00.000Z"));
    expect(p).toEqual({ v: 1, title: "T", content: "C", labels: [], source: { client: "cli", harness: "codex" }, created_at: "2026-11-28T00:00:00.000Z" });
  });

  test("parsePayload accepts the vector plaintext", () => {
    expect(parsePayload(vector.plaintext)).toEqual({
      v: 1,
      title: "Vektor uji ✓",
      content: "Catatan dari agen. Emoji 🧪 dan baris\nbaru.",
      labels: ["spike", "p1"],
      source: { client: "cli", harness: "claude-code" },
      created_at: "2026-11-28T00:00:00.000Z",
    });
  });

  test("parsePayload rejects any version other than 1", () => {
    const good = JSON.parse(vector.plaintext);
    for (const v of [2, 0, "1", null]) expect(() => parsePayload(JSON.stringify({ ...good, v }))).toThrow("bad_payload");
    const { v: _v, ...noVersion } = good;
    expect(() => parsePayload(JSON.stringify(noVersion))).toThrow("bad_payload");
  });

  test("parsePayload rejects mistyped fields and non-JSON", () => {
    const good = JSON.parse(vector.plaintext);
    const bad = [
      { ...good, title: 1 },
      { ...good, content: null },
      { ...good, labels: "spike" },
      { ...good, labels: [1] },
      { ...good, source: { client: "web", harness: "x" } },
      { ...good, source: { client: "cli" } },
      { ...good, created_at: 0 },
    ];
    for (const b of bad) expect(() => parsePayload(JSON.stringify(b))).toThrow("bad_payload");
    expect(() => parsePayload("not json")).toThrow("bad_payload");
    expect(() => parsePayload("null")).toThrow("bad_payload");
  });
});
