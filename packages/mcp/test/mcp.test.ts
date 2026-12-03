import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vector from "../../core/test/vector.json";
import { b64u, parsePayload, rawFromJwk, unseal } from "@satset/core";

// Runs the built server (bun run build first), the way a harness launches it: a child process on stdio.
const PKG = join(import.meta.dir, "..");
const DIST = join(PKG, "dist", "index.js");
const API_KEY = "satset_sk_test_only_not_a_real_key";
// The full pairing command: the agent's user may have no satset command on PATH.
const PAIR_HINT = "bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz satset pair -";

type Seen = { method: string; path: string; auth: string | null; body: string };
const seen: Seen[] = [];
let reply: () => Response = () => Response.json({ id: "item-1" }, { status: 201 });
let inbox: ReturnType<typeof Bun.serve>;
let tmp: string;
const recipientPub = rawFromJwk(vector.recipientPrivateJwk);

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "satset-mcp-test-"));
  inbox = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      seen.push({ method: req.method, path: new URL(req.url).pathname, auth: req.headers.get("authorization"), body: await req.text() });
      return reply();
    },
  });
});
afterAll(() => {
  inbox.stop(true);
  rmSync(tmp, { recursive: true, force: true });
});

function writePairing(name: string, baseUrl: string, extra: { expires_at?: string | null } = {}): string {
  const path = join(tmp, name);
  const pairing = { base_url: baseUrl, api_key: API_KEY, inbox_pub: b64u(recipientPub), inbox_key_id: "inbox-key-1", ...extra };
  writeFileSync(path, JSON.stringify(pairing), { mode: 0o600 });
  return path;
}

/** A JSON-RPC result as the tests read it. Every property is again a LooseJson, so nested reads need no `any`. */
type LooseJson = { readonly [key: string]: LooseJson } & { readonly length?: number } & Iterable<LooseJson>;
type RpcResponse = { id: number; result?: LooseJson; error?: { code: number; message: string } };

/** Spawns the server and speaks newline-delimited JSON-RPC to it. */
async function connect(pairingPath: string) {
  const proc = Bun.spawn({
    cmd: ["bun", DIST],
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, SATSET_PAIRING: pairingPath, SATSET_HARNESS: "test-harness", HOME: tmp },
  });
  const pending = new Map<number, (r: RpcResponse) => void>();
  (async () => {
    const decoder = new TextDecoder();
    let buf = "";
    for await (const chunk of proc.stdout) {
      buf += decoder.decode(chunk, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (typeof msg.id === "number" && pending.has(msg.id)) {
          pending.get(msg.id)!(msg);
          pending.delete(msg.id);
        }
      }
    }
  })();
  let nextId = 1;
  const send = (msg: object) => {
    proc.stdin.write(JSON.stringify(msg) + "\n");
    proc.stdin.flush();
  };
  const request = (method: string, params: object = {}) =>
    new Promise<RpcResponse>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, resolve);
      setTimeout(() => reject(new Error("no response to " + method)), 8000);
      send({ jsonrpc: "2.0", id, method, params });
    });
  const init = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "satset-mcp-test", version: "0.0.0" },
  });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  return {
    init,
    request,
    call: async (name: string, args: object = {}) => (await request("tools/call", { name, arguments: args })).result,
    close: async () => {
      proc.stdin.end();
      proc.kill();
      await proc.exited;
    },
  };
}

const textOf = (result: { content: { text: string }[] }): string => result.content.map((c: { text: string }) => c.text).join("\n");
const reset = (r: () => Response) => {
  seen.length = 0;
  reply = r;
};

describe("satset-mcp over stdio", () => {
  test("the built server exists at dist/index.js", () => {
    expect(existsSync(DIST)).toBe(true);
  });

  test("tools/list offers exactly satset_save_note and satset_status, no read or search tool", async () => {
    const c = await connect(writePairing("list.json", "http://127.0.0.1:" + inbox.port));
    try {
      expect(c.init.result.capabilities.tools).toBeDefined();
      const tools = (await c.request("tools/list")).result.tools as unknown as { name: string; description: string; inputSchema: Record<string, unknown> }[];
      expect(tools.map((t) => t.name).sort()).toEqual(["satset_save_note", "satset_status"]);
      const save = tools.find((t) => t.name === "satset_save_note")!;
      expect(save.inputSchema.type).toBe("object");
      expect(Object.keys(save.inputSchema.properties).sort()).toEqual(["content", "labels", "title"]);
      expect(save.inputSchema.properties.title.type).toBe("string");
      expect(save.inputSchema.properties.content.type).toBe("string");
      expect(save.inputSchema.properties.labels.type).toBe("array");
      expect(save.inputSchema.properties.labels.items.type).toBe("string");
      expect([...save.inputSchema.required].sort()).toEqual(["content", "title"]);
      expect(save.description).toContain("bell in the Satset web app");
      expect(save.description).not.toMatch(/next\sunlock/i);
      const status = tools.find((t) => t.name === "satset_status")!;
      expect(status.inputSchema.type).toBe("object");
      expect(Object.keys(status.inputSchema.properties ?? {})).toEqual([]);
    } finally {
      await c.close();
    }
  }, 20000);

  test("satset_save_note posts one sealed envelope and returns the inbox item id", async () => {
    reset(() => Response.json({ id: "item-42" }, { status: 201 }));
    const c = await connect(writePairing("save.json", "http://127.0.0.1:" + inbox.port));
    try {
      const note = { title: "Judul rahasia agen", content: "Isi catatan yang tidak boleh terlihat server", labels: ["riset"] };
      const result = await c.call("satset_save_note", note);
      expect(result.isError ?? false).toBe(false);
      expect(textOf(result)).toBe("Saved to your Satset agent inbox (id item-42). Open the bell in the Satset web app to import it as a note.");
      expect(seen.length).toBe(1);
      expect(seen[0].method).toBe("POST");
      expect(seen[0].path).toBe("/api/agent/inbox");
      expect(seen[0].auth).toBe("Bearer " + API_KEY);
      expect(seen[0].body).not.toContain(note.title);
      expect(seen[0].body).not.toContain(note.content);
      expect(seen[0].body).not.toContain("riset");
      const { envelope } = JSON.parse(seen[0].body);
      const priv = await crypto.subtle.importKey("jwk", vector.recipientPrivateJwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
      const payload = parsePayload(await unseal(envelope, priv, recipientPub));
      expect(payload.title).toBe(note.title);
      expect(payload.content).toBe(note.content);
      expect(payload.labels).toEqual(["riset"]);
      expect(payload.source).toEqual({ client: "mcp", harness: "test-harness" });
    } finally {
      await c.close();
    }
  }, 20000);

  test("a 401 key_revoked answer comes back as isError with the code", async () => {
    reset(() => Response.json({ error: "API key revoked", code: "key_revoked" }, { status: 401 }));
    const c = await connect(writePairing("revoked.json", "http://127.0.0.1:" + inbox.port));
    try {
      const result = await c.call("satset_save_note", { title: "t", content: "c" });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain("key_revoked");
      expect(seen.length).toBe(1);
    } finally {
      await c.close();
    }
  }, 20000);

  test("an unreachable inbox comes back as isError with network_error", async () => {
    const dead = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
    const port = dead.port;
    dead.stop(true);
    const c = await connect(writePairing("dead.json", "http://127.0.0.1:" + port));
    try {
      const result = await c.call("satset_save_note", { title: "t", content: "c" });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain("network_error");
    } finally {
      await c.close();
    }
  }, 20000);

  test("satset_save_note without a pairing is isError with the pair instruction and sends nothing", async () => {
    reset(() => Response.json({ id: "never" }, { status: 201 }));
    const c = await connect(join(tmp, "missing", "pairing.json"));
    try {
      const result = await c.call("satset_save_note", { title: "t", content: "c" });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain(PAIR_HINT);
      expect(seen.length).toBe(0);
    } finally {
      await c.close();
    }
  }, 20000);

  test("satset_status without a pairing says not paired with the pair instruction", async () => {
    const c = await connect(join(tmp, "missing", "pairing.json"));
    try {
      const result = await c.call("satset_status");
      expect(textOf(result)).toContain("Not paired");
      expect(textOf(result)).toContain(PAIR_HINT);
    } finally {
      await c.close();
    }
  }, 20000);

  test("satset_status when paired shows the base URL, a key preview and the fingerprint, never the full key", async () => {
    const base = "http://127.0.0.1:" + inbox.port;
    const c = await connect(writePairing("status.json", base));
    try {
      const result = await c.call("satset_status");
      const text = textOf(result);
      expect(result.isError ?? false).toBe(false);
      expect(text).toContain("Paired: yes");
      expect(text).toContain(base);
      expect(text).toContain("satset_sk_");
      expect(text).toContain(API_KEY.slice(-4));
      expect(text).not.toContain(API_KEY);
      // Fingerprint of the vector recipient key, computed independently in the spike.
      expect(text).toContain("IZQS-IVGB-G4BO-OZMY-DPS2");
      expect(text).toContain("Key expires: not recorded");
    } finally {
      await c.close();
    }
  }, 20000);

  test("satset_status shows Key expires: <ISO> for a dated key and never for a null expiry", async () => {
    const base = "http://127.0.0.1:" + inbox.port;
    const dated = await connect(writePairing("dated.json", base, { expires_at: "2027-02-26T10:00:00.000Z" }));
    try {
      expect(textOf(await dated.call("satset_status"))).toContain("Key expires: 2027-02-26T10:00:00.000Z");
    } finally {
      await dated.close();
    }
    const open = await connect(writePairing("never.json", base, { expires_at: null }));
    try {
      expect(textOf(await open.call("satset_status"))).toContain("Key expires: never");
    } finally {
      await open.close();
    }
  }, 20000);
});
