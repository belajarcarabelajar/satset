/**
 * @file noteDraftStorage.ts
 * @description Persists note drafts to localStorage as a fallback when the
 * Supabase session disconnects or the browser closes unexpectedly.
 *
 * Uses {@link safeStorage} for quota-safe JSON serialization so that writes
 * never throw in private-browsing or quota-exceeded scenarios.
 *
 * Draft lifecycle:
 * 1. Every content/title change writes a draft via {@link saveDraft}.
 * 2. After a successful Supabase save the draft is cleared via {@link clearDraft}.
 * 3. On note open, {@link loadDraft} checks for a newer local draft.
 *
 * @module lib
 */

import { safeStorage } from '@/lib/safeStorage';
import { encryptV3, decryptV3, isV3 } from '@/lib/e2ee/keys';

const DRAFT_KEY_PREFIX = 'note-draft-';

/** Shape persisted into localStorage. */
export interface NoteDraft {
  title: string;
  content: string;
  /** Unix-ms timestamp when the draft was written. */
  savedAt: number;
}

/** v3 data key used to keep drafts encrypted at rest. */
export interface DraftKey {
  dek: CryptoKey;
  keyId: string;
}

/** Build the localStorage key for a given note. */
const draftKey = (noteId: string): string => `${DRAFT_KEY_PREFIX}${noteId}`;

const isV3Draft = (draft: NoteDraft): boolean => isV3(draft.title) || isV3(draft.content);

const writeEncryptedDraft = async (
  noteId: string,
  title: string,
  content: string,
  savedAt: number,
  key: DraftKey,
): Promise<void> => {
  const draft: NoteDraft = {
    title: await encryptV3(title, key.dek, key.keyId),
    content: await encryptV3(content, key.dek, key.keyId),
    savedAt,
  };
  safeStorage.set(draftKey(noteId), draft);
};

/**
 * Persist a draft for a note. Without a key the draft is stored as given (legacy);
 * with a key both fields are stored as v3.
 */
export function saveDraft(noteId: string, title: string, content: string, key: DraftKey): Promise<void>;
export function saveDraft(noteId: string, title: string, content: string): void;
export function saveDraft(noteId: string, title: string, content: string, key?: DraftKey): void | Promise<void> {
  if (!key) {
    const draft: NoteDraft = { title, content, savedAt: Date.now() };
    safeStorage.set(draftKey(noteId), draft);
    return;
  }
  return writeEncryptedDraft(noteId, title, content, Date.now(), key);
}

const loadDraftWithKey = async (noteId: string, key: DraftKey): Promise<NoteDraft | null> => {
  const draft = safeStorage.get<NoteDraft>(draftKey(noteId));
  if (!draft) return null;

  let title: string;
  let content: string;
  try {
    title = isV3(draft.title) ? await decryptV3(draft.title, key.dek) : draft.title;
    content = isV3(draft.content) ? await decryptV3(draft.content, key.dek) : draft.content;
  } catch {
    return null;
  }

  // A draft written before unlock is plaintext at rest; encrypt it in place on first read.
  if ([draft.title, draft.content].some((value) => value && !isV3(value))) {
    await writeEncryptedDraft(noteId, title, content, draft.savedAt, key);
  }
  return { title, content, savedAt: draft.savedAt };
};

/**
 * Load a previously saved draft, or `null` if none exists. Without a key a v3 draft
 * also gives `null`: handing over the blob would let the editor save it as note text.
 */
// The keyless signature stays last: `ReturnType<typeof loadDraft>` in callers reads the last overload.
export function loadDraft(noteId: string, key: DraftKey): Promise<NoteDraft | null>;
export function loadDraft(noteId: string): NoteDraft | null;
export function loadDraft(noteId: string, key?: DraftKey): NoteDraft | null | Promise<NoteDraft | null> {
  if (key) return loadDraftWithKey(noteId, key);
  const draft = safeStorage.get<NoteDraft>(draftKey(noteId));
  return draft && isV3Draft(draft) ? null : draft;
}

/** Remove the draft for a note (call after a successful server save). */
export function clearDraft(noteId: string): void {
  safeStorage.remove(draftKey(noteId));
}

/** Collected up front, because writing or removing while iterating shifts `localStorage.key(i)`. */
const draftStorageKeys = (): string[] => {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(DRAFT_KEY_PREFIX)) {
      keys.push(key);
    }
  }
  return keys;
};

/** Remove all note drafts (e.g. on explicit sign-out). */
export function clearAllDrafts(): void {
  try {
    draftStorageKeys().forEach((k) => safeStorage.remove(k));
  } catch {
    // Ignore — storage may be unavailable
  }
}

/** Note ids touched by {@link encryptPlainDrafts}. */
export interface DraftSweepResult {
  encrypted: string[];
  failed: string[];
}

const isPlainField = (value: unknown): value is string => typeof value === 'string' && value !== '' && !isV3(value);

const logDraftFailure = (noteId: string, reason: string): void => {
  // Only the note id and an error name: a message or the draft itself could carry note text.
  if (import.meta.env.DEV) console.log('[WARN]', '[Drafts] draft left unencrypted:', noteId, reason);
};

/**
 * Rewrite every draft on the device that still holds plaintext to v3, field by field.
 * v3 and empty fields are kept as they are, and so is `savedAt`. A draft that cannot be
 * encrypted or written stays untouched and is reported in `failed`. Never rejects.
 *
 * Draft keys carry no user, so `ownsNote` decides which drafts are this user's: a draft
 * of another user's note (a shared device without logout) is left as it is, because
 * sealing it with this user's key would make it unreadable to its owner.
 */
export async function encryptPlainDrafts(
  key: DraftKey,
  ownsNote: (noteId: string) => Promise<boolean>,
): Promise<DraftSweepResult> {
  const result: DraftSweepResult = { encrypted: [], failed: [] };
  let storageKeys: string[];
  try {
    storageKeys = draftStorageKeys();
  } catch {
    return result;
  }
  for (const storageKey of storageKeys) {
    const noteId = storageKey.slice(DRAFT_KEY_PREFIX.length);
    const draft = safeStorage.get<NoteDraft>(storageKey);
    if (!draft || !(isPlainField(draft.title) || isPlainField(draft.content))) continue;
    let owned: boolean;
    try {
      owned = await ownsNote(noteId);
    } catch {
      owned = false;
    }
    if (!owned) continue;
    let next: NoteDraft;
    try {
      next = {
        ...draft,
        title: isPlainField(draft.title) ? await encryptV3(draft.title, key.dek, key.keyId) : draft.title,
        content: isPlainField(draft.content) ? await encryptV3(draft.content, key.dek, key.keyId) : draft.content,
      };
    } catch (error: unknown) {
      result.failed.push(noteId);
      logDraftFailure(noteId, error instanceof Error ? error.name : typeof error);
      continue;
    }
    if (!safeStorage.set(storageKey, next)) {
      result.failed.push(noteId);
      logDraftFailure(noteId, 'StorageWriteFailed');
      continue;
    }
    result.encrypted.push(noteId);
  }
  return result;
}
