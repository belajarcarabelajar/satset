import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import vector from "./vector.json";
import { b64u, rawFromJwk, type Pairing } from "../src/index";
import { loadPairing, pairingPath, savePairing } from "../src/config";

const base = join(homedir(), ".cache", "tmp", "satset-agent-api", "t1-" + crypto.randomUUID().slice(0, 8));
const sample: Pairing = {
  base_url: "https://satset.example",
  api_key: "satset_sk_test_only_not_a_real_key",
  inbox_pub: b64u(rawFromJwk(vector.recipientPrivateJwk)),
  inbox_key_id: "inbox-key-1",
};
const mode = (p: string) => statSync(p).mode & 0o777;

beforeAll(() => mkdirSync(base, { recursive: true }));
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe("pairingPath", () => {
  test("defaults to $HOME/.config/satset/pairing.json", () => {
    expect(pairingPath({ HOME: "/home/someone" })).toBe("/home/someone/.config/satset/pairing.json");
  });

  test("SATSET_PAIRING overrides the default", () => {
    expect(pairingPath({ HOME: "/home/someone", SATSET_PAIRING: "/elsewhere/p.json" })).toBe("/elsewhere/p.json");
  });

  test("an empty SATSET_PAIRING falls back to the default", () => {
    expect(pairingPath({ HOME: "/home/someone", SATSET_PAIRING: "" })).toBe("/home/someone/.config/satset/pairing.json");
  });
});

describe("pairing store", () => {
  test("savePairing writes the file with mode 0600 inside a new directory with mode 0700", async () => {
    const p = join(base, "fresh", "satset", "pairing.json");
    await savePairing(sample, p);
    expect(mode(p)).toBe(0o600);
    expect(mode(join(base, "fresh", "satset"))).toBe(0o700);
    expect(mode(join(base, "fresh"))).toBe(0o700);
  });

  test("savePairing tightens an existing world-readable file to 0600", async () => {
    const dir = join(base, "existing");
    mkdirSync(dir, { recursive: true });
    const p = join(dir, "pairing.json");
    writeFileSync(p, "{}", { mode: 0o644 });
    await savePairing(sample, p);
    expect(mode(p)).toBe(0o600);
  });

  test("loadPairing reads back what savePairing wrote", async () => {
    const p = join(base, "roundtrip", "pairing.json");
    await savePairing(sample, p);
    expect(await loadPairing(p)).toEqual(sample);
  });

  test("loadPairing returns null when the file is missing", async () => {
    expect(await loadPairing(join(base, "missing", "pairing.json"))).toBeNull();
  });

  test("loadPairing throws bad_pairing for malformed content", async () => {
    const dir = join(base, "malformed");
    mkdirSync(dir, { recursive: true });
    const cases = ["not json", "[]", JSON.stringify({ ...sample, api_key: "other_key" }), JSON.stringify({ ...sample, inbox_pub: "AAAA" })];
    for (const [i, text] of cases.entries()) {
      const p = join(dir, i + ".json");
      writeFileSync(p, text);
      await expect(loadPairing(p)).rejects.toThrow("bad_pairing");
    }
  });

  test("the default path follows SATSET_PAIRING from the environment", async () => {
    const p = join(base, "env", "pairing.json");
    const before = process.env.SATSET_PAIRING;
    process.env.SATSET_PAIRING = p;
    try {
      await savePairing(sample);
      expect(mode(p)).toBe(0o600);
      expect(await loadPairing()).toEqual(sample);
    } finally {
      if (before === undefined) delete process.env.SATSET_PAIRING;
      else process.env.SATSET_PAIRING = before;
    }
  });
});
