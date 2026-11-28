import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import vector from "./vector.json";
import {
  MAX_ENVELOPE_BYTES,
  b64u,
  checkEnvelopeShape,
  parseEnvelope,
  rawFromJwk,
  seal,
  unb64u,
  unseal,
} from "../src/index";

const P256 = { name: "ECDH", namedCurve: "P-256" } as const;
const fixed = () => ({ ephemeralPrivateJwk: vector.ephemeralPrivateJwk, salt: unb64u(vector.salt), iv: unb64u(vector.iv) });
const recipientPub = () => rawFromJwk(vector.recipientPrivateJwk);
const importPriv = (jwk: JsonWebKey) => crypto.subtle.importKey("jwk", jwk, P256, false, ["deriveBits"]);
const recipientPriv = () => importPriv(vector.recipientPrivateJwk);

// Flips one bit in one base64url field of the envelope and re-encodes it, keeping the shape valid.
function flipBit(envelope: string, field: number, byteIndex = 0): string {
  const parts = envelope.split("|");
  const bytes = unb64u(parts[field]);
  bytes[byteIndex] ^= 0x01;
  parts[field] = b64u(bytes);
  return parts.join("|");
}

const header = vector.expected.slice(0, vector.expected.lastIndexOf("|"));
const withField = (field: number, value: string) => {
  const parts = vector.expected.split("|");
  parts[field] = value;
  return parts.join("|");
};
const shapeError = (value: unknown) => {
  try {
    checkEnvelopeShape(value);
    return "accepted";
  } catch (e) {
    return (e as Error).message;
  }
};

describe("amplop tersegel v1 known-answer vector", () => {
  test("seal with the vector's fixed ephemeral key, salt and iv reproduces the expected envelope byte for byte", async () => {
    expect(await seal(vector.plaintext, recipientPub(), fixed())).toBe(vector.expected);
  });

  test("unseal opens the vector envelope with the recipient private key", async () => {
    expect(await unseal(vector.expected, await recipientPriv(), recipientPub())).toBe(vector.plaintext);
  });

  test("seal without fixed inputs uses a fresh ephemeral key and still round-trips", async () => {
    const a = await seal("halo", recipientPub());
    const b = await seal("halo", recipientPub());
    expect(a).not.toBe(b);
    expect(a.split("|")[2]).not.toBe(b.split("|")[2]);
    expect(await unseal(a, await recipientPriv(), recipientPub())).toBe("halo");
  });

  test("seal refuses an inbox public key that is not a 65-byte uncompressed point", async () => {
    await expect(seal("x", recipientPub().slice(1))).rejects.toThrow();
  });
});

describe("unseal rejects tampering", () => {
  test("a flipped ciphertext bit", async () => {
    await expect(unseal(flipBit(vector.expected, 5, 10), await recipientPriv(), recipientPub())).rejects.toThrow();
  });

  test("a flipped iv bit", async () => {
    await expect(unseal(flipBit(vector.expected, 4), await recipientPriv(), recipientPub())).rejects.toThrow();
  });

  test("a flipped salt bit", async () => {
    await expect(unseal(flipBit(vector.expected, 3), await recipientPriv(), recipientPub())).rejects.toThrow();
  });

  test("a flipped ephemeral public key bit in the header", async () => {
    await expect(unseal(flipBit(vector.expected, 2, 40), await recipientPriv(), recipientPub())).rejects.toThrow();
  });

  test("a changed algorithm token is rejected as unsupported_algorithm", async () => {
    await expect(unseal(withField(1, "p384"), await recipientPriv(), recipientPub())).rejects.toThrow("unsupported_algorithm");
  });

  test("a wrong private key", async () => {
    await expect(unseal(vector.expected, await importPriv(vector.ephemeralPrivateJwk), recipientPub())).rejects.toThrow();
  });

  test("a wrong inbox public key in the key derivation", async () => {
    const otherPub = rawFromJwk(vector.ephemeralPrivateJwk);
    await expect(unseal(vector.expected, await recipientPriv(), otherPub)).rejects.toThrow();
  });

  test("an s2 envelope is rejected as unsupported_version before any decrypt", async () => {
    await expect(unseal(withField(0, "s2"), await recipientPriv(), recipientPub())).rejects.toThrow("unsupported_version");
  });
});

describe("checkEnvelopeShape", () => {
  test("accepts the vector envelope", () => {
    expect(shapeError(vector.expected)).toBe("accepted");
  });

  test("the size cap is 262144", () => {
    expect(MAX_ENVELOPE_BYTES).toBe(262144);
  });

  test("a non-string is bad_envelope", () => {
    for (const v of [undefined, null, 42, {}, ["s1"], new Uint8Array(4)]) expect(shapeError(v)).toBe("bad_envelope");
  });

  test("over 262144 characters is too_large even when the rest is garbage", () => {
    expect(shapeError("s1|p256|" + "!".repeat(262144))).toBe("too_large");
    expect(shapeError(header + "|" + "A".repeat(262144 - header.length))).toBe("too_large");
  });

  test("exactly 262144 characters of valid shape is accepted", () => {
    const env = header + "|" + "A".repeat(262144 - header.length - 1);
    expect(env.length).toBe(262144);
    expect(shapeError(env)).toBe("accepted");
  });

  test("an unknown version is unsupported_version", () => {
    expect(shapeError(withField(0, "s2"))).toBe("unsupported_version");
    expect(shapeError("hello")).toBe("unsupported_version");
  });

  test("an unknown algorithm is unsupported_algorithm", () => {
    expect(shapeError(withField(1, "x25519"))).toBe("unsupported_algorithm");
  });

  test("a wrong field count is bad_envelope", () => {
    expect(shapeError(header)).toBe("bad_envelope");
    expect(shapeError(vector.expected + "|AAAA")).toBe("bad_envelope");
  });

  test("characters outside base64url are bad_envelope", () => {
    const ct = vector.expected.split("|")[5];
    expect(shapeError(withField(5, "+" + ct.slice(1)))).toBe("bad_envelope");
    expect(shapeError(withField(5, ct + "="))).toBe("bad_envelope");
    const eph = vector.expected.split("|")[2];
    expect(shapeError(withField(2, eph.slice(0, 86) + "/"))).toBe("bad_envelope");
  });

  test("wrong fixed field lengths are bad_envelope", () => {
    const [, , eph, salt, iv] = vector.expected.split("|");
    expect(shapeError(withField(2, eph.slice(0, 86)))).toBe("bad_envelope");
    expect(shapeError(withField(3, salt.slice(0, 21)))).toBe("bad_envelope");
    expect(shapeError(withField(3, salt + "A"))).toBe("bad_envelope");
    expect(shapeError(withField(4, iv.slice(0, 15)))).toBe("bad_envelope");
    // A ciphertext shorter than the 16-byte GCM tag plus one byte cannot be real.
    expect(shapeError(withField(5, "A".repeat(22)))).toBe("bad_envelope");
    expect(shapeError(withField(5, ""))).toBe("bad_envelope");
  });
});

describe("parseEnvelope", () => {
  test("decodes the vector fields and keeps the header as AAD", () => {
    const p = parseEnvelope(vector.expected);
    expect(p.header).toBe(header);
    expect(Array.from(p.salt)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(Array.from(p.iv)).toEqual([0xa0, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xab]);
    expect(p.ephPub.length).toBe(65);
    expect(p.ephPub[0]).toBe(4);
    expect(p.ct.length).toBeGreaterThan(16);
  });

  test("runs the shape check first", () => {
    expect(() => parseEnvelope(withField(0, "s2"))).toThrow("unsupported_version");
  });
});

describe("base64url and JWK helpers", () => {
  test("b64u encodes without padding using - and _", () => {
    expect(b64u(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
    expect(b64u(new Uint8Array([]))).toBe("");
  });

  test("unb64u decodes the vector salt", () => {
    expect(Array.from(unb64u(vector.salt))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  });

  test("unb64u rejects characters outside base64url", () => {
    expect(() => unb64u("ab+c")).toThrow();
    expect(() => unb64u("abc=")).toThrow();
  });

  test("rawFromJwk builds 0x04 || x || y", () => {
    const raw = rawFromJwk(vector.recipientPrivateJwk);
    expect(raw.length).toBe(65);
    expect(raw[0]).toBe(4);
    expect(b64u(raw.slice(1, 33))).toBe(vector.recipientPrivateJwk.x);
    expect(b64u(raw.slice(33))).toBe(vector.recipientPrivateJwk.y);
  });

  test("rawFromJwk rejects a non P-256 key", () => {
    expect(() => rawFromJwk({ kty: "EC", crv: "P-384", x: "AA", y: "AA" })).toThrow();
    expect(() => rawFromJwk({ kty: "RSA", n: "AA", e: "AQAB" })).toThrow();
  });
});

describe("browser-safe entry", () => {
  test("nothing reachable from the package root imports a node: module", () => {
    const src = join(dirname(import.meta.path), "..", "src");
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const text = readFileSync(join(src, file), "utf8");
      for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
        expect(m[1].startsWith("node:")).toBe(false);
        if (m[1].startsWith("./")) visit(m[1].slice(2).replace(/(\.ts)?$/, ".ts"));
      }
    };
    visit("index.ts");
    expect(seen.has("envelope.ts")).toBe(true);
    expect(seen.has("config.ts")).toBe(false);
  });
});
