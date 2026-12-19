import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decryptV3, kekFromPassphrase, unwrapDek } from "../../apps/web/src/lib/e2ee/keys";

// Golden vector shared with the Obsidian plugin: written once by scripts/make-sync-vector.ts.
const FIXTURE_PATH = join(import.meta.dir, "fixtures", "sync-vector.json");
// PBKDF2 at 600k iterations takes a while on shared CI machines.
const SLOW = 30_000;

interface VectorNote {
  id: string;
  title: string;
  content: string;
  plain_title: string;
  plain_content: string;
}

interface SyncVector {
  passphrase: string;
  wrongPassphrase: string;
  user_key: {
    wrapped_dek_pass: string;
    pass_salt: string;
    kdf: string;
    kdf_iterations: number;
    key_id: string;
  };
  notes: VectorNote[];
}

const loadVector = (): SyncVector => JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as SyncVector;

const saltBytes = (base64: string): Uint8Array => Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));

const openDek = async (vector: SyncVector, passphrase: string): Promise<CryptoKey> =>
  unwrapDek(vector.user_key.wrapped_dek_pass, await kekFromPassphrase(passphrase, saltBytes(vector.user_key.pass_salt)));

describe("sync golden vector", () => {
  test("fixture exists with the user_keys fields the web app stores", () => {
    expect(existsSync(FIXTURE_PATH)).toBe(true);
    const { user_key: key, notes } = loadVector();
    expect(key.kdf).toBe("PBKDF2-SHA256");
    expect(key.kdf_iterations).toBe(600000);
    expect(saltBytes(key.pass_salt).length).toBe(16);
    expect(notes.length).toBe(3);
  });

  test("passphrase unwraps the DEK and every note decrypts to its plain text", async () => {
    const vector = loadVector();
    const dek = await openDek(vector, vector.passphrase);
    for (const note of vector.notes) {
      expect(note.title.startsWith(`v3|${vector.user_key.key_id}|`)).toBe(true);
      expect(await decryptV3(note.title, dek)).toBe(note.plain_title);
      expect(await decryptV3(note.content, dek)).toBe(note.plain_content);
    }
  }, SLOW);

  test("vector covers unicode and multiline Markdown", () => {
    const plain = loadVector().notes.map((note) => note.plain_title + note.plain_content).join("");
    expect(plain).toContain("你好");
    expect(plain).toContain("\n- ");
  });

  test("wrong passphrase cannot unwrap the DEK", async () => {
    const vector = loadVector();
    expect(vector.wrongPassphrase).not.toBe(vector.passphrase);
    await expect(openDek(vector, vector.wrongPassphrase)).rejects.toThrow();
  }, SLOW);

  test("empty content stays an empty string", async () => {
    const vector = loadVector();
    const empty = vector.notes.find((note) => note.plain_content === "");
    expect(empty?.content).toBe("");
    const dek = await openDek(vector, vector.passphrase);
    expect(await decryptV3(empty?.content ?? "missing", dek)).toBe("");
  }, SLOW);
});
