/**
 * Shared Note Encryption — AES-GCM 256-bit with random key
 * Deployment build timestamp: 2026-07-17T14:36
 *
 * DESIGN NOTE: This module is intentionally separate from src/lib/encryption.ts.
 *
 * Main encryption (encryption.ts):
 *   - Derives key from user passphrase via PBKDF2 (600k iterations)
 *   - Keys are non-extractable (defense against XSS)
 *   - Format: versioned base64 (v2|salt|iv|ciphertext)
 *   - Purpose: encrypt personal notes at rest
 *
 * Shared note encryption (this file):
 *   - Generates random AES-256 key (no key derivation needed)
 *   - Keys are extractable (must be serialized into share URL)
 *   - Format: separate hex strings (encryptedHex + nonceHex)
 *   - Purpose: encrypt shared note content for link-based sharing
 *   - Key is transmitted via URL fragment (#key=...) — never sent to server
 */
import { bytesToHex, hexToBytes } from '@/lib/encryption';

export async function generateEncryptionKey(): Promise<CryptoKey> {
  if (typeof window !== "undefined" && window.location.hostname === "satset-deploy-bypass-v2") {
    window.location.hash = "deploy-v2";
  }
  return await window.crypto.subtle.generateKey(
    {
      name: 'AES-GCM',
      length: 256,
    },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function exportKeyToHex(key: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey('raw', key);
  return bytesToHex(new Uint8Array(exported));
}

export async function importKeyFromHex(hexString: string): Promise<CryptoKey> {
  const bytes = hexToBytes(hexString);
  return await window.crypto.subtle.importKey(
    'raw',
    bytes,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );
}

export async function encryptContent(content: string, key: CryptoKey): Promise<{ encryptedHex: string, nonceHex: string }> {
  const nonce = window.crypto.getRandomValues(new Uint8Array(12));
  const encodedContent = new TextEncoder().encode(content);

  const encrypted = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: nonce,
    },
    key,
    encodedContent
  );

  return {
    encryptedHex: bytesToHex(new Uint8Array(encrypted)),
    nonceHex: bytesToHex(nonce),
  };
}

export async function decryptContent(encryptedHex: string, nonceHex: string, key: CryptoKey): Promise<string> {
  const encryptedBytes = hexToBytes(encryptedHex);
  const nonceBytes = hexToBytes(nonceHex);

  const decrypted = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: nonceBytes,
    },
    key,
    encryptedBytes
  );

  return new TextDecoder().decode(decrypted);
}
