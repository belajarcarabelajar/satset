export const RESEND_EMAILS_URL = "https://api.resend.com/emails";
// DMARC on belajarcarabelajar.com is p=reject strict, so the From domain must be exactly this one.
export const EMAIL_FROM = "Satset <noreply@belajarcarabelajar.com>";
export const SIGN_IN_URL = "https://satset.belajarcarabelajar.com/auth";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Carries only the HTTP status: the Resend error body can quote the recipient address. */
export class EmailSendError extends Error {
  constructor(readonly status: number) {
    super(`Resend request failed with status ${status}`);
    this.name = "EmailSendError";
  }
}

export async function sendEmail(apiKey: string, message: EmailMessage): Promise<{ id: string }> {
  const response = await fetch(RESEND_EMAILS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to: [message.to], subject: message.subject, html: message.html, text: message.text }),
  });
  if (!response.ok) throw new EmailSendError(response.status);
  const body = (await response.json()) as { id?: unknown };
  if (typeof body?.id !== "string") throw new EmailSendError(response.status);
  return { id: body.id };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// A fixed origin, not the request's, so the link always points at the real site.
export const VERIFY_EMAIL_URL = "https://satset.belajarcarabelajar.com/auth/confirm";
export const RESET_PASSWORD_URL = "https://satset.belajarcarabelajar.com/auth/reset";
// The contact the public legal and security pages already list.
export const SUPPORT_EMAIL = "iwan@belajarcarabelajar.com";

/** The signup verification link, in Indonesian. The token is base64url, so it needs no escaping. */
export function verificationEmail(to: string, token: string): EmailMessage {
  const link = `${VERIFY_EMAIL_URL}?token=${token}`;
  const subject = "Verifikasi email akun Satset kamu";
  const text = [
    "Halo,",
    "",
    "Seseorang mendaftar akun Satset dengan alamat email ini. Kalau itu kamu, buka tautan ini lalu tekan tombol Verifikasi:",
    link,
    "",
    "Tautan berlaku 24 jam.",
    "",
    "Kalau kamu tidak mendaftar, abaikan saja email ini. Akun tidak bisa dipakai tanpa verifikasi.",
    "",
    "Satset",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    "<p>Seseorang mendaftar akun Satset dengan alamat email ini. Kalau itu kamu, buka tautan di bawah lalu tekan tombol Verifikasi.</p>",
    `<p><a href="${link}">Verifikasi email</a></p>`,
    `<p>Atau buka tautan ini: ${link}</p>`,
    "<p>Tautan berlaku 24 jam.</p>",
    "<p>Kalau kamu tidak mendaftar, abaikan saja email ini. Akun tidak bisa dipakai tanpa verifikasi.</p>",
    "<p>Satset</p>",
  ].join("\n");
  return { to, subject, html, text };
}

/**
 * Sent instead of a verification link when someone signs up with an address that already has a
 * verified account, so signup can answer the same way for every address. It carries no token.
 */
export function accountExistsEmail(to: string): EmailMessage {
  const subject = "Ada yang mencoba mendaftar Satset dengan email kamu";
  const text = [
    "Halo,",
    "",
    "Seseorang baru saja mencoba membuat akun Satset baru dengan alamat email ini. Alamat ini sudah punya akun, jadi tidak ada akun baru yang dibuat dan akunmu tidak berubah.",
    "",
    'Kalau itu kamu, masuk saja lewat tautan ini. Kalau dulu kamu mendaftar dengan Google, pilih "Continue with Google":',
    SIGN_IN_URL,
    "",
    "Kalau bukan kamu, abaikan email ini. Password dan catatanmu tetap aman.",
    "",
    "Satset",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    "<p>Seseorang baru saja mencoba membuat akun Satset baru dengan alamat email ini. Alamat ini sudah punya akun, jadi tidak ada akun baru yang dibuat dan akunmu tidak berubah.</p>",
    "<p>Kalau itu kamu, masuk saja lewat tautan di bawah. Kalau dulu kamu mendaftar dengan Google, pilih &quot;Continue with Google&quot;.</p>",
    `<p><a href="${SIGN_IN_URL}">Masuk ke Satset</a></p>`,
    `<p>Atau buka tautan ini: ${SIGN_IN_URL}</p>`,
    "<p>Kalau bukan kamu, abaikan email ini. Password dan catatanmu tetap aman.</p>",
    "<p>Satset</p>",
  ].join("\n");
  return { to, subject, html, text };
}

/** The invitation, in Indonesian, naming the inviter. The subject carries no user text. */
export function inviteEmail(to: string, inviter: string): EmailMessage {
  const name = inviter.replace(/\s+/g, " ").trim().slice(0, 100);
  const subject = "Kamu diundang ke Satset";
  const text = [
    "Halo,",
    "",
    `${name} mengundang kamu untuk memakai Satset, aplikasi catatan.`,
    "",
    "Buat akun atau masuk lewat tautan ini:",
    SIGN_IN_URL,
    "",
    "Kalau kamu tidak mengenal pengirimnya, abaikan saja email ini.",
    "",
    "Satset",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    `<p>${escapeHtml(name)} mengundang kamu untuk memakai Satset, aplikasi catatan.</p>`,
    `<p><a href="${SIGN_IN_URL}">Buat akun atau masuk ke Satset</a></p>`,
    `<p>Atau buka tautan ini: ${SIGN_IN_URL}</p>`,
    "<p>Kalau kamu tidak mengenal pengirimnya, abaikan saja email ini.</p>",
    "<p>Satset</p>",
  ].join("\n");
  return { to, subject, html, text };
}

/** The email-change confirmation link, sent to the new address. It opens the same /auth/confirm page. */
export function emailChangeEmail(to: string, token: string): EmailMessage {
  const link = `${VERIFY_EMAIL_URL}?token=${token}`;
  const subject = "Konfirmasi email baru akun Satset kamu";
  const text = [
    "Halo,",
    "",
    "Seseorang meminta agar akun Satset dipindah ke alamat email ini. Kalau itu kamu, buka tautan ini lalu ketik password akun untuk mengonfirmasi:",
    link,
    "",
    "Tautan berlaku 24 jam.",
    "",
    "Kalau kamu tidak memintanya, abaikan saja email ini. Email akun tidak berubah tanpa konfirmasi.",
    "",
    "Satset",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    "<p>Seseorang meminta agar akun Satset dipindah ke alamat email ini. Kalau itu kamu, buka tautan di bawah lalu ketik password akun untuk mengonfirmasi.</p>",
    `<p><a href="${link}">Konfirmasi email baru</a></p>`,
    `<p>Atau buka tautan ini: ${link}</p>`,
    "<p>Tautan berlaku 24 jam.</p>",
    "<p>Kalau kamu tidak memintanya, abaikan saja email ini. Email akun tidak berubah tanpa konfirmasi.</p>",
    "<p>Satset</p>",
  ].join("\n");
  return { to, subject, html, text };
}

/** Sent to the old address once an email change is confirmed. It carries no token. */
export function emailChangedNotice(to: string, newEmail: string): EmailMessage {
  const subject = "Email akun Satset kamu sudah diganti";
  const text = [
    "Halo,",
    "",
    `Email akun Satset yang tadinya memakai alamat ini sudah diganti menjadi ${newEmail}.`,
    "",
    `Kalau bukan kamu yang menggantinya, segera kirim email ke ${SUPPORT_EMAIL} supaya akunmu bisa dipulihkan.`,
    "",
    "Satset",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    `<p>Email akun Satset yang tadinya memakai alamat ini sudah diganti menjadi ${escapeHtml(newEmail)}.</p>`,
    `<p>Kalau bukan kamu yang menggantinya, segera kirim email ke <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> supaya akunmu bisa dipulihkan.</p>`,
    "<p>Satset</p>",
  ].join("\n");
  return { to, subject, html, text };
}

/** The password reset link. The token is base64url, so it needs no escaping. */
export function passwordResetEmail(to: string, token: string): EmailMessage {
  const link = `${RESET_PASSWORD_URL}?token=${token}`;
  const subject = "Atur ulang password akun Satset kamu";
  const text = [
    "Halo,",
    "",
    "Seseorang meminta pengaturan ulang password akun Satset untuk alamat email ini. Kalau itu kamu, buka tautan ini lalu buat password baru:",
    link,
    "",
    "Tautan berlaku 1 jam.",
    "",
    "Password login tidak membuka catatan terenkripsi. Catatan itu tetap dibuka dengan passphrase enkripsi kamu.",
    "",
    "Kalau kamu tidak memintanya, abaikan saja email ini. Password kamu tidak berubah.",
    "",
    "Satset",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    "<p>Seseorang meminta pengaturan ulang password akun Satset untuk alamat email ini. Kalau itu kamu, buka tautan di bawah lalu buat password baru.</p>",
    `<p><a href="${link}">Atur ulang password</a></p>`,
    `<p>Atau buka tautan ini: ${link}</p>`,
    "<p>Tautan berlaku 1 jam.</p>",
    "<p>Password login tidak membuka catatan terenkripsi. Catatan itu tetap dibuka dengan passphrase enkripsi kamu.</p>",
    "<p>Kalau kamu tidak memintanya, abaikan saja email ini. Password kamu tidak berubah.</p>",
    "<p>Satset</p>",
  ].join("\n");
  return { to, subject, html, text };
}
