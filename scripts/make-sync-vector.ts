#!/usr/bin/env bun
/**
 * Writes server/test/fixtures/sync-vector.json, the golden vector the Obsidian plugin pins its crypto to.
 * Run once: bun scripts/make-sync-vector.ts. Every value is throwaway; rerunning changes the DEK, salt and ciphertext,
 * so commit the new fixture to both repos together.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { encryptV3, generateDek, kekFromPassphrase, PBKDF2_ITERATIONS, wrapDek } from "../apps/web/src/lib/e2ee/keys";

const OUT = join(import.meta.dir, "..", "server", "test", "fixtures", "sync-vector.json");
const PASSPHRASE = "vektor-uji-satset-2026";
const WRONG_PASSPHRASE = "vektor-uji-satset-2025";
const SALT_BYTES = 16;
// Same string as KDF_NAME in apps/web/src/hooks/useE2ee.ts; importing that hook pulls in the app path aliases.
const KDF_NAME = "PBKDF2-SHA256";

const PLAIN_NOTES = [
  { title: "Catatan rahasia: 你好 ✓", content: "Rapat jam 09.00 di ruang kecil, bawa laptop. Kopi ☕ dan teh, Ünïcödé." },
  {
    title: "Daftar belanja mingguan",
    content: "# Belanja\n\n- beras 5 kg\n- telur 1 kg\n- **kopi** bubuk\n\n> catatan: cek promo dulu\n",
  },
  { title: "Judul tanpa isi", content: "" },
];

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
// Zero-prefixed ids: scripts/leak-scan.ts treats random UUIDs in tracked files as possible personal data.
const keyId = "00000000-0000-4000-8000-0000000000c0";
const dek = await generateDek();
const wrapped = await wrapDek(dek, await kekFromPassphrase(PASSPHRASE, salt));

const notes = [];
for (const [i, plain] of PLAIN_NOTES.entries()) {
  notes.push({
    id: `00000000-0000-4000-8000-0000000000c${i + 1}`,
    title: await encryptV3(plain.title, dek, keyId),
    content: await encryptV3(plain.content, dek, keyId),
    plain_title: plain.title,
    plain_content: plain.content,
  });
}

const vector = {
  passphrase: PASSPHRASE,
  wrongPassphrase: WRONG_PASSPHRASE,
  user_key: {
    wrapped_dek_pass: wrapped,
    pass_salt: toBase64(salt),
    kdf: KDF_NAME,
    kdf_iterations: PBKDF2_ITERATIONS,
    key_id: keyId,
  },
  notes,
};

writeFileSync(OUT, `${JSON.stringify(vector, null, 2)}\n`);
console.log(`wrote ${OUT}`);
