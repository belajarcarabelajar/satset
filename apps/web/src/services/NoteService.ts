import { notesApi } from "@/api/notesApi";
import { encryptNoteFields, isKeyValid } from "@/lib/encryption";
import { encryptV3 } from "@/lib/e2ee/keys";
import { syncManager } from "@/lib/syncManager";
import type { LocalNote } from "@/lib/db";
import type { Note } from "@/hooks/useNotes";

export class EncryptionUnavailableError extends Error {
  constructor() {
    super("Encryption unavailable");
    this.name = "EncryptionUnavailableError";
  }
}

/** The server refused a new note because the Free plan is at its note limit (code `note_limit`). */
export class NoteLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoteLimitError";
  }
}

export class NoteService {
  /**
   * Universal gateway for creating a new note (organic or imported).
   * Handles optional client-side encryption, IndexedDB fallback (offline-first),
   * and server (D1) synchronization.
   */
  static async createEncryptedNote({
    id,
    timestamp,
    userId,
    rawTitle = "Untitled Note",
    rawContent = "",
    encryptionKey,
    encryptionSalt,
    dek,
    keyId,
    labels = [],
    pinned = false,
    archived = false,
  }: {
    id?: string;
    timestamp?: number;
    userId: string;
    rawTitle?: string;
    rawContent?: string;
    encryptionKey?: CryptoKey | null;
    encryptionSalt?: Uint8Array | null;
    /** v3 data key; with `dek` or `keyId` set the note is written as v3 or not at all. */
    dek?: CryptoKey | null;
    keyId?: string | null;
    labels?: string[];
    pinned?: boolean;
    archived?: boolean;
  }): Promise<{
    note: Note;
    error: Error | null;
    isNetworkError: boolean;
  }> {
    const noteId = id || crypto.randomUUID();
    const noteTimestamp = timestamp || Date.now();

    const note: Note = {
      id: noteId,
      title: rawTitle,
      content: rawContent,
      contentLoaded: true,
      timestamp: noteTimestamp,
      pinned,
      labels,
      archived,
      encrypted: false,
    };

    const localNote: Omit<LocalNote, "synced_at"> = {
      id: noteId,
      user_id: userId,
      title: rawTitle,
      content: rawContent,
      contentLoaded: true,
      timestamp: noteTimestamp,
      pinned,
      labels,
      archived,
      encrypted: false,
    };

    let titleToSave = rawTitle;
    let contentToSave = rawContent;
    let encrypted = false;
    let encryptionVersion: "v2" | "v3" | null = null;

    try {
      if (dek || keyId) {
        if (!dek || !keyId) throw new Error("E2EE key is locked");
        titleToSave = await encryptV3(rawTitle, dek, keyId);
        contentToSave = await encryptV3(rawContent, dek, keyId);
        encrypted = true;
        encryptionVersion = "v3";
      } else if (encryptionKey && encryptionSalt && isKeyValid(encryptionKey)) {
        const { encryptedTitle, encryptedContent } = await encryptNoteFields(
          rawTitle, rawContent, encryptionKey, encryptionSalt
        );
        titleToSave = encryptedTitle;
        contentToSave = encryptedContent;
        encrypted = true;
        encryptionVersion = "v2";
      }
    } catch (err: unknown) {
      // No plaintext fallback: nothing reaches IndexedDB, the queue or the server, so the
      // note lives only in the caller's state until a key can encrypt it.
      if (import.meta.env.DEV) {
        console.log("[WARN]", "[NoteService] Encryption unavailable, note not saved:", err instanceof Error ? err.message : "unknown");
      }
      return { note, error: new EncryptionUnavailableError(), isNetworkError: false };
    }

    note.encrypted = encrypted;
    localNote.title = titleToSave;
    localNote.content = contentToSave;
    localNote.encrypted = encrypted;

    // Phase 2: Write to IndexedDB BEFORE the server (offline-first write).
    // synced_at=0 marks this note as not yet confirmed by the server.
    try {
      await syncManager.putLocalNote({ ...localNote, synced_at: 0 } as LocalNote);
    } catch {
      // Ignore IndexedDB unavailable errors
    }

    // Queue before the request: a tab closed mid-request would otherwise leave
    // a synced_at=0 note that no later push ever sends.
    let queuedAt: number | null = null;
    try {
      await syncManager.enqueueOperation("create", noteId, userId, localNote);
      queuedAt = Date.now();
    } catch (err) {
      if (import.meta.env.DEV) console.log("[WARN]", "[NoteService] enqueueOperation ignored:", err);
    }

    // Insert through the D1 API
    const { error } = await notesApi.insertNote({
      id: noteId,
      user_id: userId,
      title: titleToSave,
      content: contentToSave,
      timestamp: noteTimestamp,
      pinned,
      labels,
      archived,
      encrypted,
      encryption_version: encryptionVersion,
    });

    if (error && (error as { code?: unknown }).code === "note_limit") {
      // A refusal is final, not offline: keeping the row or the queue entry would leave a ghost note.
      try {
        await syncManager.deleteLocalNote(noteId);
        await syncManager.dequeueOperation(noteId, Number.MAX_SAFE_INTEGER);
      } catch (err) {
        if (import.meta.env.DEV) console.log("[WARN]", "[NoteService] note limit rollback ignored:", err);
      }
      return { note, error: new NoteLimitError(error.message), isNetworkError: false };
    }

    if (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", "[NoteService] Error creating note on the server:", error);
      }
      // Phase 2: Offline-first: the note stays in IndexedDB and in the queue for a later sync.
      if (queuedAt === null) {
        try {
          await syncManager.enqueueOperation("create", noteId, userId, localNote);
        } catch (err) {
          if (import.meta.env.DEV) console.log("[WARN]", "[NoteService] enqueueOperation ignored:", err);
        }
      }

      return { note, error: new Error(error.message), isNetworkError: true };
    }

    // Server confirmed: mark synced in IndexedDB
    try {
      await syncManager.putLocalNote({ ...localNote, synced_at: Date.now() } as LocalNote);
    } catch (err) {
      if (import.meta.env.DEV) console.log("[WARN]", "[NoteService] putLocalNote ignored:", err);
    }

    // Drop the queue entry last; it stays when an edit was queued meanwhile.
    if (queuedAt !== null) {
      try {
        await syncManager.dequeueOperation(noteId, queuedAt);
      } catch (err) {
        if (import.meta.env.DEV) console.log("[WARN]", "[NoteService] dequeueOperation ignored:", err);
      }
    }

    return { note, error: null, isNetworkError: false };
  }
}
