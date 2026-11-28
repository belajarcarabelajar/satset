/**
 * Fase B key hierarchy: one random DEK per user encrypts every note (format v3).
 * KEKs derived from the passphrase (PBKDF2) or the recovery key (HKDF) only wrap the DEK,
 * so changing the passphrase rewraps the DEK and leaves notes untouched.
 */

export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 12;

const RECOVERY_KEY_BYTES = 32;
const RECOVERY_INFO = 'satset-e2ee-recovery-v1';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_KEY_CHARS = Math.ceil((RECOVERY_KEY_BYTES * 8) / 5);
const IV_LENGTH = 12;
const V3_PREFIX = 'v3|';

export class PassphraseTooShortError extends Error {
  constructor() {
    super('Passphrase is too short');
    this.name = 'PassphraseTooShortError';
  }
}

export class InvalidRecoveryKeyError extends Error {
  constructor() {
    super('Invalid recovery key');
    this.name = 'InvalidRecoveryKeyError';
  }
}

const aesGcm256 = () => ({ name: 'AES-GCM', length: 256 });
const kekUsages = (): KeyUsage[] => ['wrapKey', 'unwrapKey'];
const dekUsages = (): KeyUsage[] => ['encrypt', 'decrypt'];

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

const base64ToBytes = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const randomIv = (): Uint8Array => crypto.getRandomValues(new Uint8Array(IV_LENGTH));

export const generateDek = (): Promise<CryptoKey> =>
  crypto.subtle.generateKey(aesGcm256(), true, dekUsages());

export const wrapDek = async (dek: CryptoKey, kek: CryptoKey): Promise<string> => {
  const iv = randomIv();
  const wrapped = await crypto.subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv: iv as BufferSource });
  return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(wrapped))}`;
};

const parseWrapped = (wrapped: string): { iv: Uint8Array; ct: Uint8Array } => {
  const parts = wrapped.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Invalid wrapped key');
  }
  let iv: Uint8Array;
  let ct: Uint8Array;
  try {
    iv = base64ToBytes(parts[0]);
    ct = base64ToBytes(parts[1]);
  } catch (error: unknown) {
    // eslint-disable-next-line preserve-caught-error -- generic crypto error on purpose, the cause stays out of the thrown error
    throw new Error(`Invalid wrapped key (${error instanceof Error ? error.name : 'decode'})`);
  }
  if (iv.length !== IV_LENGTH) {
    throw new Error('Invalid wrapped key');
  }
  return { iv, ct };
};

const unwrapWith = (wrapped: string, kek: CryptoKey, extractable: boolean): Promise<CryptoKey> => {
  const { iv, ct } = parseWrapped(wrapped);
  return crypto.subtle.unwrapKey(
    'raw',
    ct as BufferSource,
    kek,
    { name: 'AES-GCM', iv: iv as BufferSource },
    { name: 'AES-GCM' },
    extractable,
    dekUsages(),
  );
};

export const unwrapDek = async (wrapped: string, kek: CryptoKey): Promise<CryptoKey> =>
  unwrapWith(wrapped, kek, false);

/**
 * A device only ever holds the non-extractable DEK from unwrapDek, which wrapKey refuses.
 * Changing the passphrase (or setting one after recovery) therefore starts from the bundle:
 * the extractable copy lives only inside this call.
 */
export const rewrapDek = async (wrapped: string, oldKek: CryptoKey, newKek: CryptoKey): Promise<string> =>
  wrapDek(await unwrapWith(wrapped, oldKek, true), newKek);

export const kekFromPassphrase = async (pass: string, salt: Uint8Array): Promise<CryptoKey> => {
  if (pass.length < MIN_PASSPHRASE_LENGTH) {
    throw new PassphraseTooShortError();
  }
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pass) as BufferSource,
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    aesGcm256(),
    false,
    kekUsages(),
  );
};

const encodeBase32 = (bytes: Uint8Array): string => {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    buffer = (buffer << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  }
  return out;
};

export const newRecoveryKey = (): { bytes: Uint8Array; display: string } => {
  const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY_KEY_BYTES));
  const display = (encodeBase32(bytes).match(/.{1,4}/g) ?? []).join('-');
  return { bytes, display };
};

export const parseRecoveryKey = (display: string): Uint8Array => {
  const clean = display.replace(/[\s-]/g, '').toUpperCase();
  if (clean.length !== RECOVERY_KEY_CHARS) {
    throw new InvalidRecoveryKeyError();
  }
  const out = new Uint8Array(RECOVERY_KEY_BYTES);
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (let i = 0; i < clean.length; i++) {
    const value = BASE32_ALPHABET.indexOf(clean[i]);
    if (value === -1) {
      throw new InvalidRecoveryKeyError();
    }
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[index++] = (buffer >> bits) & 0xff;
      buffer &= (1 << bits) - 1;
    }
  }
  // 52 characters carry 260 bits for 256; non-zero leftovers mean a typo in the last character.
  if (buffer !== 0) {
    throw new InvalidRecoveryKeyError();
  }
  return out;
};

export const kekFromRecovery = async (bytes: Uint8Array): Promise<CryptoKey> => {
  const material = await crypto.subtle.importKey('raw', bytes as BufferSource, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(0) as BufferSource,
      info: new TextEncoder().encode(RECOVERY_INFO) as BufferSource,
    },
    material,
    aesGcm256(),
    false,
    kekUsages(),
  );
};

export const isV3 = (text: string): boolean =>
  typeof text === 'string' && text.startsWith(V3_PREFIX) && text.split('|').length === 4;

export const encryptV3 = async (text: string, dek: CryptoKey, keyId: string): Promise<string> => {
  if (!keyId || keyId.includes('|')) {
    throw new Error('Invalid key id');
  }
  if (!text) return text;
  const iv = randomIv();
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    dek,
    new TextEncoder().encode(text) as BufferSource,
  );
  return `${V3_PREFIX}${keyId}|${bytesToBase64(iv)}|${bytesToBase64(new Uint8Array(ct))}`;
};

export const decryptV3 = async (blob: string, dek: CryptoKey): Promise<string> => {
  if (!blob) return blob;
  if (!isV3(blob)) {
    throw new Error('Not a v3 blob');
  }
  const [, , ivB64, ctB64] = blob.split('|');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(ivB64) as BufferSource },
      dek,
      base64ToBytes(ctB64) as BufferSource,
    );
    return new TextDecoder().decode(plain);
  } catch (error: unknown) {
    if (import.meta.env.DEV) {
      console.log('[ERROR]', '[E2EE] v3 decrypt failed:', error instanceof Error ? error.name : 'unknown');
    }
    // eslint-disable-next-line preserve-caught-error -- generic crypto error on purpose, the cause stays out of the thrown error
    throw new Error('Decryption failed');
  }
};
