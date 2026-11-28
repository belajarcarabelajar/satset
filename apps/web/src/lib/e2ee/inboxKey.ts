/**
 * Agent inbox keypair: a per-user P-256 key that agents seal notes to. The private key is
 * stored encrypted by the DEK; the public key and fingerprint shown to the user are always
 * derived from the decrypted private key, never taken from the stored public-key column.
 */
import { b64u, encodePairing, fingerprint, rawFromJwk } from '@satset/core';

const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;
const IV_LENGTH = 12;

export interface InboxKeyFields {
  inbox_public_key: string;
  inbox_private_key_enc: string;
  inbox_key_id: string;
  inbox_key_created_at: string;
}

export interface InboxKeyRow {
  inbox_public_key: string | null;
  inbox_private_key_enc: string | null;
  inbox_key_id: string | null;
  inbox_key_created_at?: string | null;
}

export type PairingView =
  | { ok: true; pairing: string; fingerprint: string }
  | { ok: false; warning: 'inbox_key_mismatch'; fingerprint: string };

// Same base64 and iv.ct shape as the wrapped DEK in keys.ts.
const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
};

const base64ToBytes = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

const parseStored = (enc: string): { iv: Uint8Array; ct: Uint8Array } => {
  const parts = enc.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error('Invalid inbox key');
  let iv: Uint8Array;
  let ct: Uint8Array;
  try {
    iv = base64ToBytes(parts[0]);
    ct = base64ToBytes(parts[1]);
  } catch {
    throw new Error('Invalid inbox key');
  }
  if (iv.length !== IV_LENGTH) throw new Error('Invalid inbox key');
  return { iv, ct };
};

/**
 * Creates a new inbox keypair. The DEK only allows encrypt and decrypt (wrapKey is refused),
 * so the PKCS8 bytes are AES-GCM encrypted under it.
 */
export const createInboxKey = async (dek: CryptoKey): Promise<InboxKeyFields> => {
  const pair = (await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, dek, pkcs8 as BufferSource),
  );
  pkcs8.fill(0);
  return {
    inbox_public_key: b64u(publicRaw),
    inbox_private_key_enc: `${bytesToBase64(iv)}.${bytesToBase64(ct)}`,
    inbox_key_id: crypto.randomUUID(),
    inbox_key_created_at: new Date().toISOString(),
  };
};

/**
 * Decrypts the stored private key, derives the raw public key from its JWK x and y, and
 * returns a non-extractable copy for unsealing.
 */
export const openInboxKey = async (
  enc: string,
  dek: CryptoKey,
): Promise<{ privateKey: CryptoKey; publicRaw: Uint8Array }> => {
  const { iv, ct } = parseStored(enc);
  const pkcs8 = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, dek, ct as BufferSource),
  );
  try {
    const extractable = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, P256, true, ['deriveBits']);
    const publicRaw = rawFromJwk(await crypto.subtle.exportKey('jwk', extractable));
    const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, P256, false, ['deriveBits']);
    return { privateKey, publicRaw };
  } finally {
    pkcs8.fill(0);
  }
};

/** Fingerprint of the derived public key and whether the stored column agrees with it. */
export const describeInboxKey = async (
  row: InboxKeyRow,
  dek: CryptoKey,
): Promise<{ fingerprint: string; matches: boolean; publicB64u: string }> => {
  if (!row.inbox_private_key_enc) throw new Error('No inbox key');
  const { publicRaw } = await openInboxKey(row.inbox_private_key_enc, dek);
  const publicB64u = b64u(publicRaw);
  return { fingerprint: await fingerprint(publicRaw), matches: publicB64u === row.inbox_public_key, publicB64u };
};

/**
 * The pairing string, or a mismatch warning (and no pairing string) when the stored public key was swapped.
 * `expiresAt` is the API key's expiry: null for a key that never expires, left out for an unknown expiry.
 */
export const pairingView = async (
  row: InboxKeyRow,
  dek: CryptoKey,
  apiKey: string,
  baseUrl: string,
  expiresAt?: string | null,
): Promise<PairingView> => {
  const view = await describeInboxKey(row, dek);
  if (!view.matches || !row.inbox_key_id) {
    return { ok: false, warning: 'inbox_key_mismatch', fingerprint: view.fingerprint };
  }
  return {
    ok: true,
    pairing: encodePairing({
      base_url: baseUrl,
      api_key: apiKey,
      inbox_pub: view.publicB64u,
      inbox_key_id: row.inbox_key_id,
      expires_at: expiresAt,
    }),
    fingerprint: view.fingerprint,
  };
};

/** Items sealed to the old key could never be opened after a rotation, so the inbox must be empty first. */
export const canRotateInboxKey = (pendingItems: number): boolean => pendingItems === 0;
