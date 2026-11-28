import { describe, it, expect, beforeAll } from 'vitest';
import { b64u, fingerprint, parsePairing, seal, unb64u, unseal } from '@satset/core';
import vector from '../../../../../../packages/core/test/vector.json';
import { generateDek } from '../keys';
import { canRotateInboxKey, createInboxKey, openInboxKey, pairingView } from '../inboxKey';

const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;
const API_KEY = 'satset_sk_' + 'a'.repeat(64);
const BASE_URL = 'https://satset.example';
const IV_CT = /^[A-Za-z0-9+/]+=*\.[A-Za-z0-9+/]+=*$/;

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromB64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Opens the stored form with plain WebCrypto, so the test does not trust the module under test. */
const decryptStored = async (enc: string, dek: CryptoKey): Promise<Uint8Array> => {
  const [iv, ct] = enc.split('.');
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) as BufferSource }, dek, fromB64(ct) as BufferSource),
  );
};

/** Builds the stored form of a known private key the way the spec describes it (AES-GCM under the DEK, iv.ct). */
const storeKnownKey = async (jwk: JsonWebKey, dek: CryptoKey): Promise<string> => {
  const key = await crypto.subtle.importKey('jwk', jwk, P256, true, ['deriveBits']);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', key));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, pkcs8));
  return `${b64(iv)}.${b64(ct)}`;
};

const vectorPublicRaw = (): Uint8Array => {
  const { x, y } = vector.recipientPrivateJwk;
  return new Uint8Array([4, ...unb64u(x), ...unb64u(y)]);
};

let dek: CryptoKey;

beforeAll(async () => {
  dek = await generateDek();
});

describe('createInboxKey', () => {
  it('stores the private key as iv.ct under the DEK, holding PKCS8 bytes', async () => {
    const created = await createInboxKey(dek);
    expect(created.inbox_private_key_enc).toMatch(IV_CT);
    expect(fromB64(created.inbox_private_key_enc.split('.')[0])).toHaveLength(12);
    const pkcs8 = await decryptStored(created.inbox_private_key_enc, dek);
    const imported = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, P256, true, ['deriveBits']);
    expect(imported.type).toBe('private');
  });

  it('never puts the PKCS8 bytes or the JWK d into the stored fields', async () => {
    const created = await createInboxKey(dek);
    const pkcs8 = await decryptStored(created.inbox_private_key_enc, dek);
    const key = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, P256, true, ['deriveBits']);
    const jwk = await crypto.subtle.exportKey('jwk', key);
    const stored = JSON.stringify(created);
    expect(jwk.d).toBeTruthy();
    expect(stored).not.toContain(jwk.d);
    expect(stored).not.toContain(b64(pkcs8));
    expect(stored).not.toContain(b64u(pkcs8));
  });

  it('returns the raw P-256 public key, a key id and an ISO creation time', async () => {
    const created = await createInboxKey(dek);
    const pub = unb64u(created.inbox_public_key);
    expect(pub).toHaveLength(65);
    expect(pub[0]).toBe(4);
    expect(created.inbox_key_id).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(new Date(created.inbox_key_created_at).toISOString()).toBe(created.inbox_key_created_at);
    const other = await createInboxKey(dek);
    expect(other.inbox_key_id).not.toBe(created.inbox_key_id);
  });
});

describe('openInboxKey', () => {
  it('derives the spike vector public key from a stored known private key', async () => {
    const enc = await storeKnownKey(vector.recipientPrivateJwk, dek);
    const opened = await openInboxKey(enc, dek);
    expect(b64u(opened.publicRaw)).toBe(b64u(vectorPublicRaw()));
  });

  it('returns a non-extractable private key that unseals the spike vector envelope', async () => {
    const enc = await storeKnownKey(vector.recipientPrivateJwk, dek);
    const opened = await openInboxKey(enc, dek);
    expect(opened.privateKey.extractable).toBe(false);
    expect(await unseal(vector.expected, opened.privateKey, opened.publicRaw)).toBe(vector.plaintext);
  });

  it('round trips a created key: what is sealed to the stored public key opens with the stored private key', async () => {
    const created = await createInboxKey(dek);
    const opened = await openInboxKey(created.inbox_private_key_enc, dek);
    expect(b64u(opened.publicRaw)).toBe(created.inbox_public_key);
    const envelope = await seal('catatan dari agen', unb64u(created.inbox_public_key));
    expect(await unseal(envelope, opened.privateKey, opened.publicRaw)).toBe('catatan dari agen');
  });

  it('refuses a stored key under another DEK', async () => {
    const created = await createInboxKey(dek);
    await expect(openInboxKey(created.inbox_private_key_enc, await generateDek())).rejects.toThrow();
  });
});

describe('pairingView', () => {
  it('builds a pairing string from the derived key when the stored column matches', async () => {
    const created = await createInboxKey(dek);
    const view = await pairingView(created, dek, API_KEY, BASE_URL);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(parsePairing(view.pairing)).toEqual({
      base_url: BASE_URL,
      api_key: API_KEY,
      inbox_pub: created.inbox_public_key,
      inbox_key_id: created.inbox_key_id,
    });
  });

  it('carries the API key expiry in the pairing string', async () => {
    const created = await createInboxKey(dek);
    const view = await pairingView(created, dek, API_KEY, BASE_URL, '2027-02-26T10:00:00.000Z');
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(parsePairing(view.pairing).expires_at).toBe('2027-02-26T10:00:00.000Z');
  });

  it('records expires_at null for an API key with no expiry', async () => {
    const created = await createInboxKey(dek);
    const view = await pairingView(created, dek, API_KEY, BASE_URL, null);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    const pairing = parsePairing(view.pairing);
    expect('expires_at' in pairing).toBe(true);
    expect(pairing.expires_at).toBeNull();
  });

  it('gives the @satset/core fingerprint of the derived public key', async () => {
    const enc = await storeKnownKey(vector.recipientPrivateJwk, dek);
    const row = { inbox_public_key: b64u(vectorPublicRaw()), inbox_private_key_enc: enc, inbox_key_id: 'ik-vector' };
    const view = await pairingView(row, dek, API_KEY, BASE_URL);
    expect(view.fingerprint).toBe(await fingerprint(vectorPublicRaw()));
    expect(view.fingerprint).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){4}$/);
  });

  it('warns and gives no pairing string when the stored public key differs from the derived one', async () => {
    const created = await createInboxKey(dek);
    const attacker = (await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair;
    const attackerPub = new Uint8Array(await crypto.subtle.exportKey('raw', attacker.publicKey));
    const view = await pairingView({ ...created, inbox_public_key: b64u(attackerPub) }, dek, API_KEY, BASE_URL);
    expect(view).toEqual({
      ok: false,
      warning: 'inbox_key_mismatch',
      fingerprint: await fingerprint(unb64u(created.inbox_public_key)),
    });
    expect(JSON.stringify(view)).not.toContain(API_KEY);
  });
});

describe('canRotateInboxKey', () => {
  it('allows rotation only when the agent inbox is empty', () => {
    expect(canRotateInboxKey(0)).toBe(true);
    expect(canRotateInboxKey(1)).toBe(false);
    expect(canRotateInboxKey(500)).toBe(false);
  });
});
