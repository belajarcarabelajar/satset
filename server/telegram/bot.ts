/**
 * Telegram bot (@SatsetSyncBot): pairing, commands, text capture into telegram_inbox, and photo
 * OCR once the user turned it on in the web app. Each update is handled inline in the webhook
 * request after its update_id row is written, so a delivery Telegram retries is skipped.
 */
import { NOTE_LIMIT_MESSAGE, overNoteLimit } from "../billing/plan";
import type { DbPort } from "../db/port";
import type { OcrMediaType } from "../ai/ocr";
import { toBase64 } from "../util/base64";

/** Registered on pages.dev because Bot Fight Mode on the custom domain's zone can block Telegram. */
export const TELEGRAM_WEBHOOK_URL = "https://satset-notetaking.pages.dev/api/functions/telegram-webhook";

const MAX_MESSAGE_LENGTH = 10_000;
export const MAX_PHOTO_BYTES = 1024 * 1024;
/**
 * Claude limits for a Telegram photo: the update is processed inside the webhook request, so
 * a slow call must end (and refund its quota unit) well before the request does.
 */
export const TELEGRAM_OCR_LIMITS = { timeoutMs: 20_000, maxRetries: 0 } as const;
const CODE_TTL_MS = 10 * 60_000;
const UPDATE_TTL_MS = 7 * 24 * 60 * 60_000;
// No 0/O or 1/I, so a code read aloud is not misread; 32 symbols divide 256, so `byte % 32` is unbiased.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type OcrOutcome = { ok: true; text: string } | { ok: false; reason: "quota" | "failed" };

export interface BotDeps {
  db: DbPort;
  token: string;
  /** Reads the text of one photo for a user on the ai_ocr meter; never throws. */
  ocrPhoto: (userId: string, imageBase64: string, mediaType: OcrMediaType) => Promise<OcrOutcome>;
  /** The CREATOR_USER_ID secret; the creator has no note limit. */
  creatorId?: string;
}

interface PhotoSize {
  file_id?: unknown;
  file_size?: unknown;
}

interface TelegramMessage {
  message_id?: unknown;
  chat?: { id?: unknown };
  text?: unknown;
  caption?: unknown;
  photo?: PhotoSize[];
  voice?: unknown;
  audio?: unknown;
  video?: unknown;
  video_note?: unknown;
  document?: unknown;
}

export interface TelegramUpdate {
  update_id?: unknown;
  message?: TelegramMessage;
}

interface Linked {
  id: string;
  user_id: string;
  photo_ocr_consent: number;
}

interface Ctx {
  deps: BotDeps;
  chatId: number;
  now: Date;
}

const TEXT = {
  welcome:
    "Selamat datang di Satset Sync Bot.\n\nUntuk menghubungkan akun Satset, buat kode pairing di halaman Integrations di aplikasi Satset, lalu kirim ke sini:\n/start KODE\n\nKode berlaku 10 menit. Ketik /help untuk melihat semua perintah.",
  invalid: "Kode pairing tidak valid. Buat kode baru di halaman Integrations di aplikasi Satset, lalu kirim /start KODE.",
  expired: "Kode pairing sudah kedaluwarsa (berlaku 10 menit). Buat kode baru di halaman Integrations di aplikasi Satset.",
  already: "Akun Telegram ini sudah terhubung. Kirim pesan untuk menyimpan catatan, atau /logout untuk memutus koneksi.",
  paired:
    "Berhasil terhubung dengan Satset.\n\nKirim pesan teks ke sini dan pesan itu masuk ke Satset Inbox. Buka aplikasi Satset untuk memproses dan mengenkripsinya.\n\nKetik /help untuk melihat semua perintah.",
  notLinked: "Akun belum terhubung. Buat kode pairing di halaman Integrations di aplikasi Satset, lalu kirim /start KODE ke sini.",
  help:
    "Perintah Satset Sync Bot:\n/start KODE - hubungkan akun Satset\n/status - cek jumlah catatan di Inbox\n/logout - putuskan koneksi akun\n/help - tampilkan bantuan ini\n\n" +
    "Yang bisa dikirim:\n- Pesan teks: disimpan ke Satset Inbox.\n" +
    "- Foto: teksnya dibaca AI (Anthropic) hanya jika OCR foto Telegram sudah Anda aktifkan di halaman Integrations; tanpa itu foto hanya dicatat sebagai \"foto diterima\". Bot membaca versi foto terbesar sampai 1 MB.\n" +
    "- Pesan suara, audio, video, dan dokumen belum didukung.",
  unsupported: "Pesan suara, audio, video, dan dokumen belum didukung. Kirim teks, atau foto bila OCR foto Telegram sudah aktif.",
  unknownCommand: "Perintah tidak dikenal. Ketik /help untuk bantuan.",
  textOnly: "Maaf, saya hanya mengerti pesan teks dan foto. Ketik /help untuk bantuan.",
  saved: "Tersimpan di Satset Inbox. Buka aplikasi Satset untuk memprosesnya menjadi catatan terenkripsi.",
  saveFailed: "Gagal menyimpan catatan. Silakan coba lagi.",
  photoNoConsent:
    "Foto diterima dan dicatat di Inbox, tapi teksnya tidak dibaca karena OCR foto Telegram belum aktif. Aktifkan di halaman Integrations di aplikasi Satset bila Anda setuju foto dikirim ke penyedia AI (Anthropic) untuk dibaca teksnya.",
  photoTooLarge: "Foto terlalu besar untuk dibaca (maksimal 1 MB). Foto tetap dicatat di Inbox tanpa teks.",
  photoDownloadFailed: "Foto gagal diunduh dari Telegram. Foto dicatat di Inbox tanpa teks; silakan kirim lagi.",
  photoQuota: "Kuota OCR foto bulan ini sudah habis. Foto dicatat di Inbox tanpa teks.",
  photoFailed: "Teks foto gagal dibaca. Foto dicatat di Inbox tanpa teks; silakan coba kirim lagi nanti.",
};

/** Calls one Bot API method. Only the method and status are logged: the URL holds the bot token. */
export async function telegramApi<T = unknown>(token: string, method: string, body: Record<string, unknown> = {}): Promise<T | null> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T } | null;
    if (!res.ok || !data?.ok) {
      console.log(`[telegram] ${method} failed:`, res.status);
      return null;
    }
    return data.result ?? null;
  } catch (error: unknown) {
    console.log(`[telegram] ${method} failed:`, error instanceof Error ? error.name : typeof error);
    return null;
  }
}

/** Constant-time comparison of the X-Telegram-Bot-Api-Secret-Token header. */
export function secretMatches(received: string | null, expected: string): boolean {
  const a = new TextEncoder().encode(received ?? "");
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Replaces the caller's unpaired rows with one fresh code. A new row rather than an UPDATE,
 * so created_at is the code's age, which the webhook checks.
 */
export async function newPairingCode(db: DbPort, userId: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const code = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
  await db.prepare("DELETE FROM telegram_integrations WHERE user_id = ? AND paired = 0").bind(userId).run();
  await db
    .prepare(
      "INSERT INTO telegram_integrations (id, user_id, chat_id, pairing_code, paired, bot_token_hint, created_at) VALUES (?, ?, NULL, ?, 0, NULL, ?)",
    )
    .bind(crypto.randomUUID(), userId, code, new Date().toISOString())
    .run();
  return code;
}

export async function handleTelegramUpdate(deps: BotDeps, update: TelegramUpdate): Promise<void> {
  const updateId = update?.update_id;
  if (typeof updateId !== "number" || !Number.isSafeInteger(updateId)) return;
  const now = new Date();
  const fresh = await deps.db
    .prepare("INSERT OR IGNORE INTO telegram_updates (update_id, received_at) VALUES (?, ?)")
    .bind(updateId, now.toISOString())
    .run();
  await deps.db
    .prepare("DELETE FROM telegram_updates WHERE received_at < ?")
    .bind(new Date(now.getTime() - UPDATE_TTL_MS).toISOString())
    .run();
  if (fresh.meta.changes === 0) return;

  const message = update.message;
  const chatId = message?.chat?.id;
  if (!message || typeof chatId !== "number") return;
  const ctx: Ctx = { deps, chatId, now };

  if (Array.isArray(message.photo) && message.photo.length > 0) return await handlePhoto(ctx, message);
  if (message.voice || message.audio || message.video || message.video_note || message.document) {
    return await reply(ctx, TEXT.unsupported);
  }

  const text = typeof message.text === "string" ? message.text.trim() : "";
  if (text.startsWith("/")) {
    const [head, ...rest] = text.split(/\s+/);
    const command = head.split("@")[0].toLowerCase();
    const args = rest.join(" ");
    if (command === "/start") return await handleStart(ctx, args);
    if (command === "/status") return await handleStatus(ctx);
    if (command === "/logout" || command === "/unpair") return await handleLogout(ctx);
    if (command === "/help") return await reply(ctx, TEXT.help);
    return await reply(ctx, TEXT.unknownCommand);
  }
  if (text) return await handleText(ctx, text, message.message_id);
  return await reply(ctx, TEXT.textOnly);
}

async function reply(ctx: Ctx, text: string): Promise<void> {
  await telegramApi(ctx.deps.token, "sendMessage", { chat_id: ctx.chatId, text });
}

async function linkedAccount(ctx: Ctx): Promise<Linked | null> {
  return await ctx.deps.db
    .prepare(
      "SELECT id, user_id, photo_ocr_consent FROM telegram_integrations WHERE chat_id = ? AND paired = 1 ORDER BY created_at DESC LIMIT 1",
    )
    .bind(ctx.chatId)
    .first<Linked>();
}

async function requireLinked(ctx: Ctx): Promise<Linked | null> {
  const linked = await linkedAccount(ctx);
  if (!linked) await reply(ctx, TEXT.notLinked);
  return linked;
}

async function handleStart(ctx: Ctx, args: string): Promise<void> {
  if (!args) return await reply(ctx, TEXT.welcome);
  const db = ctx.deps.db;
  const row = await db
    .prepare(
      "SELECT id, user_id, created_at FROM telegram_integrations WHERE pairing_code = ? AND paired = 0 ORDER BY created_at DESC LIMIT 1",
    )
    .bind(args.trim().toUpperCase())
    .first<{ id: string; user_id: string; created_at: string }>();
  if (!row) return await reply(ctx, (await linkedAccount(ctx)) ? TEXT.already : TEXT.invalid);
  if (!(Date.parse(row.created_at) > ctx.now.getTime() - CODE_TTL_MS)) return await reply(ctx, TEXT.expired);

  // The consent is one setting per account, so a new pairing keeps the one the user already chose.
  const prior = await db
    .prepare("SELECT MAX(photo_ocr_consent) AS consent FROM telegram_integrations WHERE user_id = ? AND paired = 1")
    .bind(row.user_id)
    .first<{ consent: number | null }>();
  // One chat per account and one account per chat.
  await db
    .prepare("DELETE FROM telegram_integrations WHERE id <> ? AND (chat_id = ? OR (user_id = ? AND paired = 1))")
    .bind(row.id, ctx.chatId, row.user_id)
    .run();
  await db
    .prepare("UPDATE telegram_integrations SET chat_id = ?, paired = 1, pairing_code = NULL, photo_ocr_consent = ? WHERE id = ?")
    .bind(ctx.chatId, prior?.consent ?? 0, row.id)
    .run();
  await reply(ctx, TEXT.paired);
}

async function handleStatus(ctx: Ctx): Promise<void> {
  const linked = await requireLinked(ctx);
  if (!linked) return;
  const row = await ctx.deps.db
    .prepare("SELECT COUNT(*) AS cnt FROM telegram_inbox WHERE user_id = ? AND processed = 0")
    .bind(linked.user_id)
    .first<{ cnt: number }>();
  const pending = row?.cnt ?? 0;
  const ocr = `OCR foto: ${linked.photo_ocr_consent ? "aktif" : "nonaktif"}.`;
  await reply(
    ctx,
    pending === 0
      ? `Akun terhubung. Inbox kosong: semua catatan sudah diproses.\n${ocr}`
      : `Akun terhubung. Anda memiliki ${pending} catatan yang belum diproses. Buka aplikasi Satset untuk mengenkripsi dan menyimpannya.\n${ocr}`,
  );
}

async function handleLogout(ctx: Ctx): Promise<void> {
  const linked = await requireLinked(ctx);
  if (!linked) return;
  await ctx.deps.db.prepare("DELETE FROM telegram_integrations WHERE chat_id = ? AND paired = 1").bind(ctx.chatId).run();
  await reply(
    ctx,
    "Berhasil Logout. Akun Telegram ini sudah diputus dari Satset. Untuk menghubungkan lagi, buat kode baru di halaman Integrations lalu kirim /start KODE.",
  );
}

/** A Free account at the note limit could never import the message, so it is refused up front. */
async function refusedForNoteLimit(ctx: Ctx, userId: string): Promise<boolean> {
  if (!(await overNoteLimit(ctx.deps.db, userId, 1, ctx.deps.creatorId))) return false;
  await reply(ctx, `Pesan tidak disimpan. ${NOTE_LIMIT_MESSAGE}`);
  return true;
}

async function handleText(ctx: Ctx, text: string, messageId: unknown): Promise<void> {
  const linked = await requireLinked(ctx);
  if (!linked) return;
  if (await refusedForNoteLimit(ctx, linked.user_id)) return;
  const saved = await saveToInbox(ctx, linked.user_id, text, messageId);
  await reply(ctx, saved ? TEXT.saved : TEXT.saveFailed);
}

function sanitize(text: string): string {
  // eslint-disable-next-line no-control-regex -- strips control characters except tab and newlines before storage
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

function truncate(text: string): string {
  if (text.length <= MAX_MESSAGE_LENGTH) return text;
  return `${text.slice(0, MAX_MESSAGE_LENGTH)}\n\n[Teks dipotong karena melebihi 10.000 karakter]`;
}

/** Stores one inbox row and its notification; D1 has no trigger to create the notification. */
async function saveToInbox(ctx: Ctx, userId: string, text: string, messageId: unknown): Promise<boolean> {
  const clean = truncate(sanitize(text));
  if (!clean) return false;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await ctx.deps.db
    .prepare(
      "INSERT INTO telegram_inbox (id, user_id, chat_id, message_text, telegram_message_id, processed, created_at, generated_title, generated_labels) VALUES (?, ?, ?, ?, ?, 0, ?, NULL, NULL)",
    )
    .bind(id, userId, ctx.chatId, clean, typeof messageId === "number" ? messageId : null, createdAt)
    .run();
  try {
    await ctx.deps.db
      .prepare(
        "INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at, action_url, body, reference_type, reference_id) VALUES (?, ?, 'telegram', 'Pesan Telegram baru', ?, 0, ?, NULL, NULL, 'telegram_inbox', ?)",
      )
      .bind(crypto.randomUUID(), userId, "Pesan dari Telegram menunggu di Inbox.", createdAt, id)
      .run();
  } catch (error: unknown) {
    // The message is already in the inbox; a missing notification must not lose it.
    console.log("[telegram] notification insert failed:", error instanceof Error ? error.name : typeof error);
  }
  return true;
}

/** The largest PhotoSize whose file_size is known and at most 1 MB. */
function pickPhoto(sizes: PhotoSize[]): string | null {
  let best: { id: string; size: number } | null = null;
  for (const size of sizes) {
    if (typeof size?.file_id !== "string" || typeof size.file_size !== "number" || size.file_size > MAX_PHOTO_BYTES) continue;
    if (!best || size.file_size > best.size) best = { id: size.file_id, size: size.file_size };
  }
  return best?.id ?? null;
}

function mediaTypeOf(filePath: string): OcrMediaType {
  const ext = filePath.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

/** Downloads one file; the download URL holds the bot token, so only the file_id is logged. */
async function downloadPhoto(token: string, fileId: string): Promise<{ base64: string; mediaType: OcrMediaType } | null> {
  const file = await telegramApi<{ file_path?: unknown }>(token, "getFile", { file_id: fileId });
  if (typeof file?.file_path !== "string") return null;
  try {
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) {
      console.log("[telegram] file download failed:", res.status, fileId);
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > MAX_PHOTO_BYTES) {
      console.log("[telegram] file download too large:", bytes.byteLength, fileId);
      return null;
    }
    return { base64: toBase64(bytes), mediaType: mediaTypeOf(file.file_path) };
  } catch (error: unknown) {
    console.log("[telegram] file download failed:", error instanceof Error ? error.name : typeof error, fileId);
    return null;
  }
}

async function handlePhoto(ctx: Ctx, message: TelegramMessage): Promise<void> {
  const linked = await requireLinked(ctx);
  if (!linked) return;
  if (await refusedForNoteLimit(ctx, linked.user_id)) return;
  const caption = typeof message.caption === "string" ? message.caption.trim() : "";
  const prefix = caption ? `Caption: ${caption}\n\n` : "";
  const unread = async (note: string, answer: string): Promise<void> => {
    await saveToInbox(ctx, linked.user_id, `${prefix}[Foto diterima, teks tidak terbaca] ${note}`, message.message_id);
    await reply(ctx, answer);
  };

  if (!linked.photo_ocr_consent) {
    await saveToInbox(
      ctx,
      linked.user_id,
      `${prefix}[Foto diterima] Teks foto tidak dibaca karena OCR foto Telegram belum aktif.`,
      message.message_id,
    );
    return await reply(ctx, TEXT.photoNoConsent);
  }

  const fileId = pickPhoto(message.photo ?? []);
  if (!fileId) return await unread("Foto lebih besar dari 1 MB.", TEXT.photoTooLarge);
  const photo = await downloadPhoto(ctx.deps.token, fileId);
  if (!photo) return await unread("Foto gagal diunduh dari Telegram.", TEXT.photoDownloadFailed);

  const outcome = await ctx.deps.ocrPhoto(linked.user_id, photo.base64, photo.mediaType);
  if (!outcome.ok) {
    return await unread(
      outcome.reason === "quota" ? "Kuota OCR foto habis." : "OCR foto gagal.",
      outcome.reason === "quota" ? TEXT.photoQuota : TEXT.photoFailed,
    );
  }
  const saved = await saveToInbox(
    ctx,
    linked.user_id,
    `${prefix}Teks dari foto:\n${outcome.text || "(tidak ada teks di foto)"}`,
    message.message_id,
  );
  await reply(ctx, saved ? `Foto dibaca dan tersimpan di Satset Inbox (${outcome.text.length} karakter).` : TEXT.saveFailed);
}
