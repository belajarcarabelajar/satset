/**
 * Fase B key lifecycle: one DEK per user, wrapped in `user_keys` by a passphrase KEK and a
 * recovery KEK. The device keeps only the non-extractable DEK (key store). State lives in
 * one provider (`E2eeGate`), so every `useE2ee()` caller sees the same unlock and migration.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { db } from '@/lib/db';
import {
  deriveEncryptionKey,
  ENCRYPTION_VERSION_V1,
  ENCRYPTION_VERSION_V2,
  PBKDF2_ITERATIONS_V1,
  PBKDF2_ITERATIONS_V2,
} from '@/lib/encryption';
import {
  generateDek,
  kekFromPassphrase,
  kekFromRecovery,
  MIN_PASSPHRASE_LENGTH,
  newRecoveryKey,
  parseRecoveryKey,
  PassphraseTooShortError,
  PBKDF2_ITERATIONS,
  rewrapDek,
  unwrapDek,
  wrapDek,
} from '@/lib/e2ee/keys';
import { createKeyStore, indexedDbBackend } from '@/lib/e2ee/keyStore';
import { isV3 } from '@/lib/e2ee/keys';
import {
  migrateNotes,
  type LegacyServerNote,
  type ListNotesPage,
  type LocalMigrationStore,
  type SaveNote,
} from '@/lib/e2ee/migrateNotes';
import { clearNotesCache } from '@/lib/notesCache';
import { encryptPlainDrafts } from '@/lib/noteDraftStorage';
import { toast } from 'sonner';

/** sessionStorage key prefix of the cached legacy salt (useEncryption writes it, logout clears it). */
export const SALT_CACHE_PREFIX = 'enc_salt_';

export type E2eeStatus = 'loading' | 'needsSetup' | 'locked' | 'migrating' | 'ready';
export type KeyStore = ReturnType<typeof createKeyStore>;
export type LocalStoreFactory = (userId: string) => LocalMigrationStore;

export const KDF_NAME = 'PBKDF2-SHA256';
const SALT_BYTES = 16;

export interface UserKeysRow {
  user_id: string;
  wrapped_dek_pass: string;
  pass_salt: string;
  kdf: string;
  kdf_iterations: number;
  wrapped_dek_recovery: string;
  key_id: string;
  migrated_at: string | null;
}

/** A recovery key that is shown first; nothing is written until `commit` runs. */
export interface PendingRecoveryKey {
  recoveryKey: string;
  commit(): Promise<void>;
}

export interface MigrationProgress {
  done: number;
  total: number;
  failed: string[];
  error: string | null;
}

export interface E2eeValue {
  status: E2eeStatus;
  dek: CryptoKey | null;
  keyId: string | null;
  loadError: string | null;
  migration: MigrationProgress | null;
  setup(pass: string): Promise<PendingRecoveryKey>;
  unlock(pass: string): Promise<void>;
  recover(display: string, newPass: string): Promise<PendingRecoveryKey>;
  changePassphrase(oldPass: string, newPass: string): Promise<void>;
  retry(): void;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('Passphrase salah.');
    this.name = 'WrongPassphraseError';
  }
}

export class WrongRecoveryKeyError extends Error {
  constructor() {
    super('Kunci pemulihan salah');
    this.name = 'WrongRecoveryKeyError';
  }
}

const notInsideGate = (): Promise<never> => Promise.reject(new Error('E2EE belum siap'));

const OUTSIDE_GATE: E2eeValue = {
  status: 'loading',
  dek: null,
  keyId: null,
  loadError: null,
  migration: null,
  setup: notInsideGate,
  unlock: notInsideGate,
  recover: notInsideGate,
  changePassphrase: notInsideGate,
  retry: () => {},
};

export const E2eeContext = createContext<E2eeValue>(OUTSIDE_GATE);

export const useE2ee = (): E2eeValue => useContext(E2eeContext);

export const deviceKeyStore: KeyStore = createKeyStore(indexedDbBackend());

export const dexieLocalStore: LocalStoreFactory = (userId) => ({
  // synced_at === 0 marks a note that was never pushed (syncManager.ts:392).
  listUnsynced: () =>
    db.notes
      .where('user_id')
      .equals(userId)
      .filter((note) => note.synced_at === 0)
      .toArray(),
  saveLocal: async (note) => {
    await db.notes.put(note);
  },
  listQueue: () => db.sync_queue.where('user_id').equals(userId).toArray(),
  saveQueueItem: async (item) => {
    await db.sync_queue.put(item);
  },
  ownsNote: async (noteId) => (await db.notes.get(noteId))?.user_id === userId,
});

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
};

const base64ToBytes = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

const newSalt = (): Uint8Array => crypto.getRandomValues(new Uint8Array(SALT_BYTES));

export interface LegacyKeys {
  keyV1: CryptoKey;
  keyV2: CryptoKey;
  keyring: Record<string, CryptoKey>;
}

/**
 * The pre-Fase-B keys derived from `userId:email` and its historical variants. After Fase B
 * they only open legacy notes during migration.
 * Suffix meanings: _fb = empty-email variant, _fb2 = bare userId variant.
 */
export const deriveLegacyKeys = async (userId: string, email: string, salt: Uint8Array): Promise<LegacyKeys> => {
  const passphrase = `${userId}:${email}`;
  const fallbackEmptyEmail = email ? `${userId}:` : null;
  const fallbackBareId = passphrase !== userId ? userId : null;
  const derive = (pass: string) =>
    Promise.all([
      deriveEncryptionKey(pass, salt, PBKDF2_ITERATIONS_V1),
      deriveEncryptionKey(pass, salt, PBKDF2_ITERATIONS_V2),
    ]);
  const [[keyV1, keyV2], emptyEmail, bareId] = await Promise.all([
    derive(passphrase),
    fallbackEmptyEmail ? derive(fallbackEmptyEmail) : Promise.resolve(null),
    fallbackBareId ? derive(fallbackBareId) : Promise.resolve(null),
  ]);
  const keyring: Record<string, CryptoKey> = { [ENCRYPTION_VERSION_V1]: keyV1, [ENCRYPTION_VERSION_V2]: keyV2 };
  if (emptyEmail) {
    keyring[`${ENCRYPTION_VERSION_V1}_fb`] = emptyEmail[0];
    keyring[`${ENCRYPTION_VERSION_V2}_fb`] = emptyEmail[1];
  }
  if (bareId) {
    keyring[`${ENCRYPTION_VERSION_V1}_fb2`] = bareId[0];
    keyring[`${ENCRYPTION_VERSION_V2}_fb2`] = bareId[1];
  }
  return { keyV1, keyV2, keyring };
};

const loadLegacyKeyring = async (userId: string, email: string): Promise<Record<string, CryptoKey>> => {
  const { data, error } = await supabase.from('profiles').select('encryption_salt').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  const salt = (data as { encryption_salt?: string | null } | null)?.encryption_salt;
  // Without a salt no legacy key ever existed, so only plaintext notes can be left.
  if (!salt) return {};
  return (await deriveLegacyKeys(userId, email, base64ToBytes(salt))).keyring;
};

const listNotesPage =
  (userId: string): ListNotesPage =>
  async ({ offset, limit }) => {
    const { data, count, error } = await supabase
      .from('notes')
      .select('id,title,content,encrypted,encryption_version', { count: 'exact' })
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .range(offset, offset + limit - 1);
    if (error) throw new Error(error.message);
    const notes = (data ?? []) as LegacyServerNote[];
    // Without a count, keep paging until an empty page instead of stopping after the first one.
    const total =
      typeof count === 'number' ? count : notes.length < limit ? offset + notes.length : Number.MAX_SAFE_INTEGER;
    return { notes, total };
  };

const saveNote =
  (userId: string): SaveNote =>
  async (note) => {
    let query = supabase
      .from('notes')
      .update({
        title: note.title,
        content: note.content,
        encrypted: note.encrypted,
        encryption_version: note.encryption_version,
      })
      .eq('id', note.id)
      .eq('user_id', userId);
    // A row another write changed since it was listed matches nothing and is skipped. If that
    // write was legacy, e2ee_complete_migration refuses and the next run retries; if it was
    // v3, nothing is left to migrate. SQL `= NULL` never matches, so null needs `is`.
    for (const [col, value] of [
      ['title', note.originalTitle],
      ['content', note.originalContent],
    ] as const) {
      query = value === null ? query.is(col, null) : query.eq(col, value);
    }
    const { error } = await query;
    if (error) throw new Error(error.message);
  };

const isLegacyValue = (value: string | null | undefined): boolean => !!value && !isV3(value);

const LOCAL_FAILED_MESSAGE =
  'Sebagian catatan di perangkat ini tidak bisa dibuka dengan kunci lama, jadi tidak dikirim.';

const legacyKeyringOnDevice = async (userId: string, email: string): Promise<Record<string, CryptoKey>> => {
  const cachedSalt = sessionStorage.getItem(`${SALT_CACHE_PREFIX}${userId}`);
  if (cachedSalt) return (await deriveLegacyKeys(userId, email, base64ToBytes(cachedSalt))).keyring;
  try {
    return await loadLegacyKeyring(userId, email);
  } catch {
    return {};
  }
};

/**
 * Rewrites unsynced Dexie notes and queued writes to v3 before anything can push them.
 * A queued write that no legacy key opens gets `failed_at`, which the sync push skips,
 * so it is never sent. Returns the note ids left behind.
 */
const migrateLocalItems = async (
  userId: string,
  email: string,
  dek: CryptoKey,
  keyId: string,
  local: LocalMigrationStore,
): Promise<string[]> => {
  const [unsynced, queue] = await Promise.all([local.listUnsynced(), local.listQueue()]);
  const pending =
    unsynced.some((note) => isLegacyValue(note.title) || isLegacyValue(note.content)) ||
    queue.some(
      (item) =>
        item.operation !== 'delete' && (isLegacyValue(item.payload.title) || isLegacyValue(item.payload.content)),
    );
  // Deriving the legacy keys costs six PBKDF2 runs, so only pay it when something needs them.
  if (!pending) return [];
  const result = await migrateNotes({
    list: async () => ({ notes: [], total: 0 }),
    save: async () => {},
    legacyKeyring: await legacyKeyringOnDevice(userId, email),
    dek,
    keyId,
    local,
  });
  const unreadable = new Set(result.unreadable);
  for (const item of await local.listQueue()) {
    if (item.operation === 'delete' || item.failed_at !== undefined || !unreadable.has(item.note_id)) continue;
    await local.saveQueueItem({ ...item, failed_at: Date.now() });
  }
  return [...new Set([...result.unreadable, ...result.failed])];
};

const passKekFor = async (pass: string, salt: Uint8Array): Promise<CryptoKey> => {
  try {
    return await kekFromPassphrase(pass, salt);
  } catch (error: unknown) {
    // A passphrase too short to have been accepted at setup cannot be the right one.
    if (error instanceof PassphraseTooShortError) throw new WrongPassphraseError();
    throw error;
  }
};

interface CoreState {
  userId: string | null;
  status: E2eeStatus;
  row: UserKeysRow | null;
  dek: CryptoKey | null;
  loadError: string | null;
}

const LOADING: CoreState = { userId: null, status: 'loading', row: null, dek: null, loadError: null };

const statusFor = (row: UserKeysRow): E2eeStatus => (row.migrated_at ? 'ready' : 'migrating');

export const useE2eeController = (
  user: { id: string; email?: string | null } | null,
  keyStore: KeyStore,
  localStore: LocalStoreFactory,
): E2eeValue => {
  const userId = user?.id ?? null;
  const email = user?.email ?? '';
  const [state, setState] = useState<CoreState>(LOADING);
  const [migration, setMigration] = useState<MigrationProgress | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const migrationStartedFor = useRef<string | null>(null);
  // Refs, so a caller passing a new factory each render does not restart the key load.
  const emailRef = useRef(email);
  const localStoreRef = useRef(localStore);
  // Declared before the load effect, so the load reads this render's values.
  useEffect(() => {
    emailRef.current = email;
    localStoreRef.current = localStore;
  });
  // Declared before the migration effect, so a re-login in the same SPA session can run a
  // failed or finished migration again.
  useEffect(() => {
    migrationStartedFor.current = null;
  }, [userId]);

  /** Runs before the DEK is exposed, so no push can send a legacy local item first. */
  const prepareLocal = useCallback(async (id: string, dek: CryptoKey, keyId: string): Promise<void> => {
    // Ahead of the local migration, whose early returns would otherwise skip it.
    const store = localStoreRef.current(id);
    try {
      await encryptPlainDrafts({ dek, keyId }, (noteId) => store.ownsNote?.(noteId) ?? Promise.resolve(false));
    } catch (error: unknown) {
      // The error name only, so no draft text can reach the log.
      if (import.meta.env.DEV) console.log('[WARN]', '[E2EE] draft encryption failed:', error instanceof Error ? error.name : typeof error);
    }
    let left: string[];
    try {
      left = await migrateLocalItems(id, emailRef.current, dek, keyId, store);
    } catch (error: unknown) {
      if (import.meta.env.DEV) console.log('[WARN]', '[E2EE] local migration failed:', error);
      return;
    }
    if (left.length === 0) return;
    setMigration({ done: 0, total: 0, failed: left, error: LOCAL_FAILED_MESSAGE });
    toast.error(`${LOCAL_FAILED_MESSAGE} (${left.length} catatan)`);
  }, []);

  useEffect(() => {
    if (!userId) {
      setState(LOADING);
      return;
    }
    let cancelled = false;
    setState({ ...LOADING, userId });
    void (async () => {
      let row: UserKeysRow | null;
      try {
        const { data, error } = await supabase.from('user_keys').select('*').eq('user_id', userId).maybeSingle();
        if (error) throw new Error(error.message);
        row = (data as UserKeysRow | null) ?? null;
      } catch (error: unknown) {
        if (import.meta.env.DEV) console.log('[WARN]', '[E2EE] user_keys load failed:', error);
        // A failed read must never look like "no row": that would offer a second setup.
        if (!cancelled) setState({ ...LOADING, userId, loadError: 'Kunci enkripsi gagal dimuat.' });
        return;
      }
      if (cancelled) return;
      if (!row) {
        clearNotesCache(userId);
        setState({ userId, status: 'needsSetup', row: null, dek: null, loadError: null });
        return;
      }
      let dek: CryptoKey | undefined;
      try {
        dek = await keyStore.get(userId);
      } catch (error: unknown) {
        if (import.meta.env.DEV) console.log('[WARN]', '[E2EE] key store read failed:', error);
      }
      if (cancelled) return;
      if (dek) {
        await prepareLocal(userId, dek, row.key_id);
        if (cancelled) return;
      } else {
        // Without the key on this device, decrypted notes must not stay in sessionStorage.
        clearNotesCache(userId);
      }
      setState(
        dek
          ? { userId, status: statusFor(row), row, dek, loadError: null }
          : { userId, status: 'locked', row, dek: null, loadError: null },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, keyStore, reloadToken, prepareLocal]);

  // Runs at most once per login; an interrupted run resumes on the next login or load,
  // because migrateNotes skips notes that are already v3.
  useEffect(() => {
    const { status, dek, row } = state;
    if (status !== 'migrating' || !dek || !row || !userId || state.userId !== userId) return;
    if (migrationStartedFor.current === userId) return;
    migrationStartedFor.current = userId;
    void (async () => {
      setMigration({ done: 0, total: 0, failed: [], error: null });
      try {
        const result = await migrateNotes({
          list: listNotesPage(userId),
          save: saveNote(userId),
          legacyKeyring: await loadLegacyKeyring(userId, email),
          dek,
          keyId: row.key_id,
          local: localStore(userId),
          onProgress: (done, total) => setMigration((m) => ({ failed: [], error: null, ...m, done, total })),
        });
        setMigration((m) => ({ done: 0, total: 0, error: null, ...m, failed: result.failed }));
        // The shim drops the 409 body, so any error means "notes remain": retry next session.
        const { error } = await supabase.rpc('e2ee_complete_migration');
        if (error) {
          setMigration((m) => ({
            done: 0,
            total: 0,
            failed: result.failed,
            ...m,
            error: 'Sebagian catatan belum terenkripsi ulang. Akan dicoba lagi di sesi berikutnya.',
          }));
          return;
        }
        setMigration(null);
        setState((s) =>
          s.userId === userId && s.row
            ? { ...s, status: 'ready', row: { ...s.row, migrated_at: new Date().toISOString() } }
            : s,
        );
      } catch (error: unknown) {
        if (import.meta.env.DEV) console.log('[WARN]', '[E2EE] migration stopped:', error);
        setMigration((m) => ({
          done: 0,
          total: 0,
          failed: [],
          ...m,
          error: 'Enkripsi ulang terhenti. Akan dilanjutkan di sesi berikutnya.',
        }));
      }
    })();
  }, [state, userId, email, localStore]);

  const storeDek = useCallback(
    async (id: string, dek: CryptoKey) => {
      try {
        await keyStore.put(id, dek);
      } catch (error: unknown) {
        // The DEK still works for this session; the next session asks for the passphrase again.
        if (import.meta.env.DEV) console.log('[WARN]', '[E2EE] key store write failed:', error);
      }
    },
    [keyStore],
  );

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);

  const requireUser = useCallback((): string => {
    if (!userId) throw new Error('Belum masuk');
    return userId;
  }, [userId]);

  const requireRow = useCallback((): UserKeysRow => {
    if (!state.row || state.userId !== userId) throw new Error('Kunci enkripsi belum dimuat');
    return state.row;
  }, [state.row, state.userId, userId]);

  const setup = useCallback(
    async (pass: string): Promise<PendingRecoveryKey> => {
      const id = requireUser();
      if (pass.length < MIN_PASSPHRASE_LENGTH) throw new PassphraseTooShortError();
      const salt = newSalt();
      const passKek = await kekFromPassphrase(pass, salt);
      const recovery = newRecoveryKey();
      const extractableDek = await generateDek();
      const wrappedPass = await wrapDek(extractableDek, passKek);
      const wrappedRecovery = await wrapDek(extractableDek, await kekFromRecovery(recovery.bytes));
      // migrated_at is server-only, so the insert leaves it out.
      const insertable = {
        user_id: id,
        wrapped_dek_pass: wrappedPass,
        pass_salt: bytesToBase64(salt),
        kdf: KDF_NAME,
        kdf_iterations: PBKDF2_ITERATIONS,
        wrapped_dek_recovery: wrappedRecovery,
        key_id: crypto.randomUUID(),
      };
      const row: UserKeysRow = { ...insertable, migrated_at: null };
      return {
        recoveryKey: recovery.display,
        commit: async () => {
          // insert, never upsert: a second device must not replace the DEK the first one uses.
          const { error } = await supabase.from('user_keys').insert(insertable);
          if (error) {
            reload();
            throw new Error(error.message);
          }
          const dek = await unwrapDek(wrappedPass, passKek);
          await storeDek(id, dek);
          await prepareLocal(id, dek, row.key_id);
          setState({ userId: id, status: 'migrating', row, dek, loadError: null });
        },
      };
    },
    [requireUser, reload, storeDek, prepareLocal],
  );

  const unlock = useCallback(
    async (pass: string): Promise<void> => {
      const id = requireUser();
      const row = requireRow();
      const kek = await passKekFor(pass, base64ToBytes(row.pass_salt));
      let dek: CryptoKey;
      try {
        dek = await unwrapDek(row.wrapped_dek_pass, kek);
      } catch {
        throw new WrongPassphraseError();
      }
      await storeDek(id, dek);
      await prepareLocal(id, dek, row.key_id);
      setState({ userId: id, status: statusFor(row), row, dek, loadError: null });
    },
    [requireUser, requireRow, storeDek, prepareLocal],
  );

  const recover = useCallback(
    async (display: string, newPass: string): Promise<PendingRecoveryKey> => {
      const id = requireUser();
      const row = requireRow();
      if (newPass.length < MIN_PASSPHRASE_LENGTH) throw new PassphraseTooShortError();
      let recoveryKek: CryptoKey;
      try {
        recoveryKek = await kekFromRecovery(parseRecoveryKey(display));
        await unwrapDek(row.wrapped_dek_recovery, recoveryKek);
      } catch {
        throw new WrongRecoveryKeyError();
      }
      const salt = newSalt();
      const passKek = await kekFromPassphrase(newPass, salt);
      const nextRecovery = newRecoveryKey();
      const update = {
        wrapped_dek_pass: await rewrapDek(row.wrapped_dek_recovery, recoveryKek, passKek),
        pass_salt: bytesToBase64(salt),
        kdf: KDF_NAME,
        kdf_iterations: PBKDF2_ITERATIONS,
        wrapped_dek_recovery: await rewrapDek(
          row.wrapped_dek_recovery,
          recoveryKek,
          await kekFromRecovery(nextRecovery.bytes),
        ),
      };
      return {
        recoveryKey: nextRecovery.display,
        commit: async () => {
          const { error } = await supabase.from('user_keys').update(update).eq('user_id', id);
          if (error) throw new Error(error.message);
          const nextRow = { ...row, ...update };
          const dek = await unwrapDek(nextRow.wrapped_dek_pass, passKek);
          await storeDek(id, dek);
          await prepareLocal(id, dek, nextRow.key_id);
          setState({ userId: id, status: statusFor(nextRow), row: nextRow, dek, loadError: null });
        },
      };
    },
    [requireUser, requireRow, storeDek, prepareLocal],
  );

  const changePassphrase = useCallback(
    async (oldPass: string, newPass: string): Promise<void> => {
      const id = requireUser();
      const row = requireRow();
      if (newPass.length < MIN_PASSPHRASE_LENGTH) throw new PassphraseTooShortError();
      const oldKek = await passKekFor(oldPass, base64ToBytes(row.pass_salt));
      const salt = newSalt();
      const newKek = await kekFromPassphrase(newPass, salt);
      let wrapped: string;
      try {
        wrapped = await rewrapDek(row.wrapped_dek_pass, oldKek, newKek);
      } catch {
        throw new WrongPassphraseError();
      }
      const update = { wrapped_dek_pass: wrapped, pass_salt: bytesToBase64(salt), kdf: KDF_NAME, kdf_iterations: PBKDF2_ITERATIONS };
      const { error } = await supabase.from('user_keys').update(update).eq('user_id', id);
      if (error) throw new Error(error.message);
      // The DEK is unchanged, so the stored key and every note stay valid.
      setState((s) => (s.userId === id && s.row ? { ...s, row: { ...s.row, ...update } } : s));
    },
    [requireUser, requireRow],
  );

  const scoped = state.userId === userId ? state : LOADING;
  return {
    status: scoped.status,
    dek: scoped.dek,
    keyId: scoped.dek ? (scoped.row?.key_id ?? null) : null,
    loadError: scoped.loadError,
    migration,
    setup,
    unlock,
    recover,
    changePassphrase,
    retry: reload,
  };
};
