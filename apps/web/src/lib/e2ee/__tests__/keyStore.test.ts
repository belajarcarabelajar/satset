import { describe, it, expect } from 'vitest';
import { createKeyStore, type KeyStoreBackend } from '../keyStore';
import { generateDek, wrapDek, unwrapDek, kekFromRecovery, newRecoveryKey } from '../keys';

const mapBackend = (): KeyStoreBackend => {
  const map = new Map<string, CryptoKey>();
  return {
    get: async (k) => map.get(k),
    set: async (k, v) => {
      map.set(k, v);
    },
    delete: async (k) => {
      map.delete(k);
    },
  };
};

const nonExtractableKey = (): Promise<CryptoKey> =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

describe('createKeyStore', () => {
  it('put then get returns the key stored for that user', async () => {
    const store = createKeyStore(mapBackend());
    const key = await nonExtractableKey();
    await store.put('user-a', key);
    expect(await store.get('user-a')).toBe(key);
  });

  it('get returns undefined for a user with no key', async () => {
    const store = createKeyStore(mapBackend());
    expect(await store.get('user-unknown')).toBeUndefined();
  });

  it('keeps keys of different users apart, and clear removes only that user', async () => {
    const store = createKeyStore(mapBackend());
    const keyA = await nonExtractableKey();
    const keyB = await nonExtractableKey();
    await store.put('user-a', keyA);
    await store.put('user-b', keyB);

    expect(await store.get('user-b')).toBe(keyB);
    await store.clear('user-a');
    expect(await store.get('user-a')).toBeUndefined();
    expect(await store.get('user-b')).toBe(keyB);
  });

  it('refuses to store an extractable key', async () => {
    const store = createKeyStore(mapBackend());
    await expect(store.put('user-a', await generateDek())).rejects.toThrow();
    expect(await store.get('user-a')).toBeUndefined();
  });

  it('a DEK read back from the store cannot be exported', async () => {
    const store = createKeyStore(mapBackend());
    const kek = await kekFromRecovery(newRecoveryKey().bytes);
    const dek = await unwrapDek(await wrapDek(await generateDek(), kek), kek);
    await store.put('user-a', dek);

    const dekFromStore = await store.get('user-a');
    expect(dekFromStore).toBeDefined();
    expect(dekFromStore?.extractable).toBe(false);
    // Match the reason, not the name: Node 20 and 22 call it InvalidAccessException, Node 24 InvalidAccessError.
    await expect(crypto.subtle.exportKey('raw', dekFromStore as CryptoKey)).rejects.toMatchObject({
      message: expect.stringMatching(/not extractable/),
    });
  });
});
