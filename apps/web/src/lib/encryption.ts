/**
 * End-to-End Encryption Library using Web Crypto API
 * AES-GCM 256-bit encryption with PBKDF2 key derivation
 * Format: version|salt|iv|ciphertext (all base64 encoded)
 */

export const ENCRYPTION_VERSION_V1 = 'v1';
export const ENCRYPTION_VERSION_V2 = 'v2';
const CURRENT_ENCRYPTION_VERSION = ENCRYPTION_VERSION_V2;

export const PBKDF2_ITERATIONS_V1 = 100000;
export const PBKDF2_ITERATIONS_V2 = 600000;

const SALT_LENGTH = 16; // 128 bits
const IV_LENGTH = 12; // 96 bits for GCM
const KEY_LENGTH = 256; // bits

/**
 * Convert ArrayBuffer to base64 string
 */
const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

/**
 * Convert base64 string to ArrayBuffer
 */
const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
};

/**
 * Convert Uint8Array to hex string
 */
export const bytesToHex = (bytes: Uint8Array): string => {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
};

/**
 * Convert hex string to Uint8Array
 */
export const hexToBytes = (hex: string): Uint8Array => {
  const bytes = new Uint8Array(Math.ceil(hex.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
};

/**
 * Generate random salt
 */
export const generateSalt = (): Uint8Array => {
  return crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
};

/**
 * Last generated IV (base64) for deduplication.
 * AES-GCM security requires unique IVs per (key, nonce) pair.
 * While crypto.getRandomValues provides statistical uniqueness,
 * this check prevents consecutive duplicate IVs as defense-in-depth.
 */
let _prevIVBase64: string | null = null;

/**
 * Generate random IV for GCM, guaranteed different from the previous call.
 */
const generateIV = (): Uint8Array => {
  let iv: Uint8Array;
  let b64: string;
  do {
    iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    b64 = arrayBufferToBase64(iv.buffer as ArrayBuffer);
  } while (b64 === _prevIVBase64);
  _prevIVBase64 = b64;
  return iv;
};

/**
 * Derive encryption key from passphrase using PBKDF2
 *
 * SECURITY: Key is non-extractable — raw key bytes cannot be exported
 * via crypto.subtle.exportKey(). This prevents XSS-based key theft
 * even if attacker gains JavaScript execution context.
 */
export const deriveEncryptionKey = async (
  passphrase: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS_V2
): Promise<CryptoKey> => {
  if (!passphrase || passphrase.length === 0) {
    throw new Error('Passphrase is required for key derivation');
  }

  const encoder = new TextEncoder();
  const passphraseBuffer = encoder.encode(passphrase);

  // Import passphrase as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passphraseBuffer,
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );

  // Derive actual encryption key
  // SECURITY: extractable=false prevents raw key export (defense-in-depth)
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: KEY_LENGTH },
    false, // NON-EXTRACTABLE: raw key bytes cannot be exported
    ['encrypt', 'decrypt']
  );

  return key;
};

/**
 * Encrypt text using AES-GCM
 * Returns format: version|salt|iv|ciphertext (base64)
 *
 * @param plaintext - Text to encrypt
 * @param key - CryptoKey derived from PBKDF2
 * @param salt - The SAME salt used during PBKDF2 key derivation.
 *              Stored in the output so the key can be re-derived from passphrase + salt.
 */
export const encryptText = async (
  plaintext: string,
  key: CryptoKey,
  salt: Uint8Array
): Promise<string> => {
  if (!plaintext) return plaintext;

  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(plaintext);

    // Generate random IV for this encryption (unique per message)
    const iv = generateIV();

    // Encrypt with AES-GCM (includes authentication tag)
    const ciphertext = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
      },
      key,
      data
    );

    // Combine: version|salt|iv|ciphertext
    // Salt is the actual key-derivation salt (not random) so key can be re-derived
    const combined = [
      CURRENT_ENCRYPTION_VERSION,
      arrayBufferToBase64(salt.buffer as ArrayBuffer),
      arrayBufferToBase64(iv.buffer as ArrayBuffer),
      arrayBufferToBase64(ciphertext),
    ].join('|');

    return combined;
  } catch (error) {
    if (import.meta.env.DEV) {
       
      console.log("[ERROR]",'[Encryption] Failed to encrypt:', error);
    }
    // eslint-disable-next-line preserve-caught-error -- generic crypto error on purpose, the cause stays out of the thrown error
    throw new Error('Encryption failed');
  }
};

/**
 * Decrypt text using AES-GCM
 * Expects format: version|salt|iv|ciphertext (base64)
 * 
 * Supports backward compatibility:
 * - Accepts a single CryptoKey (assumes it matches the content)
 * - Accepts a Keyring (Record<version, CryptoKey>) to automatically select key based on version.
 */
export const decryptText = async (
  encrypted: string,
  keyOrKeyring: CryptoKey | Record<string, CryptoKey>
): Promise<string> => {
  if (!encrypted) return encrypted;

  // Check if text matches our encrypted format: version|salt|iv|ciphertext
  // Handles plaintext that may contain '|' chars (e.g. "option A | option B")
  const parts = encrypted.split('|');
  if (parts.length !== 4 || !isEncrypted(encrypted)) {
    if (import.meta.env.DEV) {
      console.log("[WARN]",'[Encryption] Text is not in encrypted format, returning as-is');
    }
    return encrypted;
  }

  const [version, _salt, ivB64, ciphertextB64] = parts;

  // Decode components once (shared across all attempts)
  const iv = new Uint8Array(base64ToArrayBuffer(ivB64) as ArrayBuffer);
  const ciphertext = new Uint8Array(base64ToArrayBuffer(ciphertextB64) as ArrayBuffer);

  // Single CryptoKey mode — try once, no fallback
  if (isCryptoKey(keyOrKeyring)) {
    try {
      return await decryptWithKey(keyOrKeyring, iv, ciphertext);
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]",'[Encryption] Failed to decrypt:', error);
      }
      // eslint-disable-next-line preserve-caught-error -- generic crypto error on purpose, the cause stays out of the thrown error
      throw new Error('Decryption failed');
    }
  }

  // Keyring mode — try version-matched key first, then all fallbacks.
  // Fallback keys handle the case where notes were encrypted with a
  // different passphrase variant (e.g. OAuth email was temporarily
  // unavailable during key derivation).
  const primaryKey = keyOrKeyring[version];
  const fallbackEntries: [string, CryptoKey][] = [];

  for (const [k, key] of Object.entries(keyOrKeyring)) {
    if (k !== version) fallbackEntries.push([k, key]);
  }

  if (import.meta.env.DEV) {
    console.log("[DEBUG]", '[Encryption] Keyring decrypt attempt', {
      version,
      saltB64: _salt,
      ivB64,
      ciphertextLen: ciphertext.byteLength,
      keyringKeys: Object.keys(keyOrKeyring),
      primaryKeyName: primaryKey ? version : '(none)',
      fallbackKeyNames: fallbackEntries.map(([k]) => k),
    });
  }

  if (primaryKey) {
    try {
      return await decryptWithKey(primaryKey, iv, ciphertext);
    } catch (err: unknown) {
      if (import.meta.env.DEV) {
        console.log("[DEBUG]", `[Encryption] Primary key "${version}" failed:`,
          err instanceof Error ? err.message : String(err));
      }
      // Version-matched key failed (wrong passphrase variant) — try remaining keys
    }
  }

  for (const [name, key] of fallbackEntries) {
    try {
      return await decryptWithKey(key, iv, ciphertext);
    } catch (err: unknown) {
      if (import.meta.env.DEV) {
        console.log("[DEBUG]", `[Encryption] Fallback key "${name}" failed:`,
          err instanceof Error ? err.message : String(err));
      }
      // Wrong key — silently continue to next fallback candidate
    }
  }

  // All keys exhausted
  if (import.meta.env.DEV) {
    console.log("[ERROR]",'[Encryption] All keys exhausted, decryption failed');
  }
  throw new Error('Decryption failed');
};

/**
 * Low-level decrypt helper: AES-GCM decrypt with a single key.
 * Throws on failure (wrong key, corrupted data, etc.)
 */
const decryptWithKey = async (
  key: CryptoKey,
  iv: Uint8Array,
  ciphertext: Uint8Array
): Promise<string> => {
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
};

/**
 * Check if a string is encrypted (has our format)
 */
export const isEncrypted = (text: string): boolean => {
  if (!text) return false;
  // Check for common versions
  return text.startsWith(ENCRYPTION_VERSION_V1 + '|') || text.startsWith(ENCRYPTION_VERSION_V2 + '|');
};

/**
 * Validate encryption key is ready
 */
export const isKeyValid = (key: CryptoKey | null): key is CryptoKey => {
  return key !== null && key.type === 'secret';
};

/**
 * Helper to check if object is a CryptoKey
 */
const isCryptoKey = (obj: unknown): obj is CryptoKey => {
  return obj instanceof CryptoKey;
}

/**
 * Convert salt to base64 for storage
 */
export const saltToBase64 = (salt: Uint8Array): string => {
  return arrayBufferToBase64(salt.buffer as ArrayBuffer);
};

/**
 * Convert base64 salt back to Uint8Array
 */
export const base64ToSalt = (base64: string): Uint8Array => {
  const buffer = base64ToArrayBuffer(base64);
  return new Uint8Array(buffer as ArrayBuffer);
};

/**
 * Encrypt title and content for a note with guaranteed unique IVs.
 *
 * AES-GCM requires that each (key, IV) pair is never reused. This helper
 * encrypts both fields and verifies their IVs differ, re-encrypting the
 * content if a collision is detected (defense-in-depth on top of the
 * generateIV deduplication).
 */
export const encryptNoteFields = async (
  title: string,
  content: string,
  key: CryptoKey,
  salt: Uint8Array
): Promise<{ encryptedTitle: string; encryptedContent: string }> => {
  const encryptedTitle = await encryptText(title, key, salt);
  let encryptedContent = await encryptText(content, key, salt);

  // Both must be in encrypted format for IV collision to be a concern.
  // Empty strings are returned as-is by encryptText — no IV to collide.
  if (isEncrypted(encryptedTitle) && isEncrypted(encryptedContent)) {
    const titleIV = encryptedTitle.split('|')[2];
    // Re-encrypt content until its IV differs from the title's IV.
    // generateIV already prevents consecutive duplicates, so this loop
    // should never iterate more than once in practice.
    const MAX_RETRIES = 3;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const contentIV = encryptedContent.split('|')[2];
      if (contentIV !== titleIV) break;
      encryptedContent = await encryptText(content, key, salt);
    }
  }

  return { encryptedTitle, encryptedContent };
};
