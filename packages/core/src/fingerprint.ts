const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** First 100 bits of SHA-256 over the raw inbox public key, as 20 base32 (RFC 4648) characters in groups of four. */
export async function fingerprint(raw: Uint8Array): Promise<string> {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new Uint8Array(raw)));
  let bits = "";
  for (let i = 0; i < 13; i++) bits += h[i].toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i < 20; i++) out += B32[parseInt(bits.slice(i * 5, i * 5 + 5), 2)];
  return out.match(/.{4}/g)!.join("-");
}
