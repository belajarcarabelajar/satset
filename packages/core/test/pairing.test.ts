import { describe, expect, test } from "bun:test";
import vector from "./vector.json";
import { b64u, encodePairing, fingerprint, parsePairing, rawFromJwk, unb64u, type Pairing } from "../src/index";

const recipientPub = rawFromJwk(vector.recipientPrivateJwk);
const sample: Pairing = {
  base_url: "https://satset.example",
  api_key: "satset_sk_test_only_not_a_real_key",
  inbox_pub: b64u(recipientPub),
  inbox_key_id: "inbox-key-1",
};
const encodeRaw = (obj: unknown) => "satset-pair-v1." + b64u(new TextEncoder().encode(JSON.stringify(obj)));
const pairingError = (s: string) => {
  try {
    parsePairing(s);
    return "accepted";
  } catch (e) {
    return (e as Error).message;
  }
};

describe("sidik jari", () => {
  test("the vector recipient key has the fingerprint computed independently in the spike", async () => {
    expect(await fingerprint(recipientPub)).toBe("IZQS-IVGB-G4BO-OZMY-DPS2");
  });

  test("a substituted public key gives a different fingerprint", async () => {
    const other = await fingerprint(rawFromJwk(vector.ephemeralPrivateJwk));
    expect(other).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){4}$/);
    expect(other).not.toBe("IZQS-IVGB-G4BO-OZMY-DPS2");
  });
});

describe("string pairing", () => {
  test("encodePairing uses the satset-pair-v1 prefix and parsePairing round-trips", () => {
    const s = encodePairing(sample);
    expect(s.startsWith("satset-pair-v1.")).toBe(true);
    expect(s).toMatch(/^satset-pair-v1\.[A-Za-z0-9_-]+$/);
    expect(parsePairing(s)).toEqual(sample);
  });

  test("the payload after the prefix is base64url JSON with the four fields", () => {
    const s = encodePairing(sample);
    const json = JSON.parse(new TextDecoder().decode(unb64u(s.slice("satset-pair-v1.".length))));
    expect(json).toEqual(sample);
  });

  test("surrounding whitespace from a paste is ignored", () => {
    expect(parsePairing("  " + encodePairing(sample) + "\n")).toEqual(sample);
  });

  test("a wrong prefix is bad_pairing", () => {
    expect(pairingError(encodePairing(sample).replace("satset-pair-v1.", "satset-pair-v2."))).toBe("bad_pairing");
    expect(pairingError("hello")).toBe("bad_pairing");
  });

  test("an API key without the satset_sk_ prefix is bad_pairing", () => {
    expect(pairingError(encodeRaw({ ...sample, api_key: "sk_live_abc" }))).toBe("bad_pairing");
  });

  test("an inbox public key that is not 65 bytes is bad_pairing", () => {
    expect(pairingError(encodeRaw({ ...sample, inbox_pub: b64u(recipientPub.slice(0, 64)) }))).toBe("bad_pairing");
    expect(pairingError(encodeRaw({ ...sample, inbox_pub: b64u(new Uint8Array(33)) }))).toBe("bad_pairing");
  });

  test("an inbox public key that is not base64url is bad_pairing", () => {
    expect(pairingError(encodeRaw({ ...sample, inbox_pub: "not base64!" }))).toBe("bad_pairing");
  });

  test("a missing or empty field is bad_pairing", () => {
    for (const k of ["base_url", "api_key", "inbox_pub", "inbox_key_id"] as const) {
      const { [k]: _drop, ...rest } = sample;
      expect(pairingError(encodeRaw(rest))).toBe("bad_pairing");
      expect(pairingError(encodeRaw({ ...sample, [k]: "" }))).toBe("bad_pairing");
    }
  });

  test("a body that is not base64url JSON is bad_pairing", () => {
    expect(pairingError("satset-pair-v1.!!!")).toBe("bad_pairing");
    expect(pairingError("satset-pair-v1." + b64u(new TextEncoder().encode("not json")))).toBe("bad_pairing");
    expect(pairingError(encodeRaw(null))).toBe("bad_pairing");
  });
});
