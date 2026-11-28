/** Standard base64 (with padding) of raw bytes, using only web APIs (no nodejs_compat). */
export function toBase64(bytes: Uint8Array): string {
  // Uint8Array.prototype.toBase64 (TC39 base64 proposal) is not in the ES2022 lib types yet.
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (typeof native === "function") return native.call(bytes);
  // String.fromCharCode.apply on 32 KB chunks stays under engine argument limits and measured
  // about 5x faster than spreading the same chunks.
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  }
  return btoa(binary);
}
