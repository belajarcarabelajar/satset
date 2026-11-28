import { describe, expect, it } from "bun:test";
import { toBase64 } from "../util/base64";

// Buffer is the independent reference; production code may not rely on it (no nodejs_compat).
const reference = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64");

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 65_536) crypto.getRandomValues(bytes.subarray(i, Math.min(i + 65_536, length)));
  return bytes;
}

describe("toBase64", () => {
  it("encodes a known value", () => {
    expect(toBase64(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03]))).toBe("GkXfowECAw==");
  });

  it("encodes an empty buffer as an empty string", () => {
    expect(toBase64(new Uint8Array(0))).toBe("");
  });

  it("matches the reference on random bytes around the chunk boundary and at 3 MB", () => {
    for (const length of [1, 2, 3, 32_767, 32_768, 32_769, 100_001, 3 * 1024 * 1024 + 7]) {
      const bytes = randomBytes(length);
      expect(toBase64(bytes)).toBe(reference(bytes));
    }
  });

  it("encodes every byte value", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(toBase64(bytes)).toBe(reference(bytes));
  });

  it("matches the reference on a runtime without Uint8Array.prototype.toBase64", () => {
    const proto = Uint8Array.prototype as Uint8Array & { toBase64?: unknown };
    const saved = Object.getOwnPropertyDescriptor(proto, "toBase64");
    delete proto.toBase64;
    try {
      expect(typeof proto.toBase64).toBe("undefined");
      for (const length of [0, 1, 2, 3, 32_767, 32_768, 32_769, 3 * 1024 * 1024 + 7]) {
        const bytes = randomBytes(length);
        expect(toBase64(bytes)).toBe(reference(bytes));
      }
    } finally {
      if (saved) Object.defineProperty(proto, "toBase64", saved);
    }
  });
});
