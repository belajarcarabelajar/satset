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
