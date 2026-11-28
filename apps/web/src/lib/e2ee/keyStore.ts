export interface KeyStoreBackend {
  get(k: string): Promise<CryptoKey | undefined>;
  set(k: string, v: CryptoKey): Promise<void>;
  delete(k: string): Promise<void>;
}

const storageKey = (userId: string): string => `dek:${userId}`;

export const createKeyStore = (backend: KeyStoreBackend) => ({
  async put(userId: string, key: CryptoKey): Promise<void> {
    // AC-14: only a non-extractable DEK may rest on the device.
    if (key.extractable) {
      throw new Error('Refusing to store an extractable key');
    }
    await backend.set(storageKey(userId), key);
  },
  get(userId: string): Promise<CryptoKey | undefined> {
    return backend.get(storageKey(userId));
  },
  clear(userId: string): Promise<void> {
    return backend.delete(storageKey(userId));
  },
});

const STORE_NAME = 'keys';

/** CryptoKey is structured-cloneable, so IndexedDB keeps it without ever exposing raw bytes. */
export const indexedDbBackend = (dbName = 'satset-e2ee'): KeyStoreBackend => {
  let dbPromise: Promise<IDBDatabase> | undefined;

  const openDb = (): Promise<IDBDatabase> => {
    dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error: unknown) => {
      dbPromise = undefined;
      throw error;
    });
    return dbPromise;
  };

  // Resolves on transaction complete, so a write is durable before the caller moves on.
  const run = async <T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = op(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
  };

  return {
    get: async (k) => (await run('readonly', (store) => store.get(k))) as CryptoKey | undefined,
    set: async (k, v) => {
      await run('readwrite', (store) => store.put(v, k));
    },
    delete: async (k) => {
      await run('readwrite', (store) => store.delete(k));
    },
  };
};
