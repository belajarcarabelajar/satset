/**
 * @file Single source for the site's security claims and their stated limits.
 *
 * The text describes note encryption as it works once E2EE phase B ships: a data
 * key wrapped by a key derived from a separate encryption passphrase. Every page
 * that makes a security claim imports its wording from here, so a claim and its
 * limits change together.
 */

/** The limits an honest security claim on the site carries; every list shows the four in {@link SECURITY_LIMIT_TOPICS}. */
export interface SecurityLimits {
  /** Using an AI feature sends the note content to the AI provider. */
  ai: string;
  /** Using photo to text sends the chosen photo to the AI provider after a separate consent; Satset does not store it. */
  aiPhoto: string;
  /** Telegram messages pass through the server before import; bot photos reach the AI provider only after the account's Telegram photo OCR consent. */
  telegram: string;
  /** Users who have not logged in since the update keep the old scheme. */
  legacyUsers: string;
  /** Losing both the passphrase and the recovery key loses the notes. */
  lostKeys: string;
}

/** Display order of the limits. */
export const SECURITY_LIMIT_TOPICS = ['ai', 'telegram', 'legacyUsers', 'lostKeys'] as const satisfies readonly (keyof SecurityLimits)[];

export const securityClaims = {
  // Badge and card title stay in English because existing page tests match them verbatim.
  badge: 'End-to-End Encrypted',
  badgeNote: 'Judul dan isi catatan, dengan batasan untuk AI dan Telegram',
  featureTitle: 'End-to-End Encryption',
  featureDescription:
    'Judul dan isi catatan dienkripsi di perangkat Anda dengan passphrase enkripsi yang terpisah dari password login. Server hanya menyimpan kunci yang terbungkus. Fitur AI dan impor Telegram punya batasan, lihat Syarat & Ketentuan bagian 5.',
  tagline:
    'Satset Note-taking lahir untuk Anda yang ingin mencatat secepat Anda berpikir, dengan judul dan isi catatan yang dienkripsi di perangkat Anda sendiri. Tanpa fitur yang memusingkan, tanpa birokrasi, hanya pengalaman menulis yang lincah, gesit, dan aman.',
  summary:
    'Judul dan isi catatan Anda dienkripsi di perangkat Anda dengan kunci yang diturunkan dari passphrase enkripsi, terpisah dari password login. Server kami hanya menyimpan kunci yang terbungkus, tidak pernah passphrase atau kunci itu sendiri. Draf dan antrean sinkronisasi offline di perangkat Anda juga dienkripsi.',
  notEncrypted: 'Yang tidak dienkripsi: label, status pin, dan waktu (timestamp) catatan.',
  limits: {
    ai: 'Saat Anda memakai fitur AI, isi catatan tersebut dikirim ke penyedia AI. Persetujuan Anda diminta sekali di setiap perangkat, dan diminta lagi setelah logout.',
    aiPhoto:
      'Saat Anda memakai fitur foto ke teks, foto yang Anda pilih dikirim ke penyedia AI (Anthropic) untuk dibaca teksnya; Satset tidak menyimpan foto itu. Persetujuan Anda diminta sekali di setiap perangkat, terpisah dari persetujuan untuk catatan, dan diminta lagi setelah logout.',
    telegram:
      'Pesan Telegram melewati server kami sebelum diimpor ke catatan Anda. Enkripsi baru berlaku setelah pesan itu masuk ke catatan. Foto yang Anda kirim ke bot Telegram baru dikirim ke penyedia AI (Anthropic) untuk dibaca teksnya setelah Anda menyalakan OCR foto Telegram di aplikasi web; pengaturan ini berlaku untuk satu akun, bukan per perangkat, dan Satset tidak menyimpan foto itu.',
    legacyUsers:
      'Catatan milik pengguna yang belum login sejak pembaruan ini tetap memakai skema enkripsi lama sampai login berikutnya.',
    lostKeys: 'Jika passphrase enkripsi dan kunci pemulihan sama-sama hilang, catatan Anda tidak dapat dipulihkan.',
  } satisfies SecurityLimits,
  statusValue: 'End-to-End Encryption berbasis passphrase untuk judul dan isi catatan',
  jsonLdDescription:
    'Aplikasi pencatatan super cepat dengan judul dan isi catatan terenkripsi di perangkat, fokus pada kecepatan dan kesederhanaan',
  jsonLdFeature: 'End-to-End Encryption (judul dan isi catatan)',
  // The pricing FAQ is written in English, so its answer is too.
  pricingFaqAnswer:
    "Note titles and contents are encrypted on your device with a key derived from an encryption passphrase that is separate from your login password. Our servers store only wrapped keys, never your passphrase or the key itself. Limits: using an AI feature sends that note's content to the AI provider (you are asked once per device); using photo to text sends the photo you choose to the AI provider after a separate consent on each device, and Satset does not store it; Telegram messages pass through our server before they are imported into your notes, and a photo sent to the Telegram bot goes to the AI provider (Anthropic) only after you turn on Telegram photo OCR in the web app (one setting per account, not per device), and Satset does not store it; notes of users who have not logged in since the update stay on the old scheme until their next login; and if you lose both your passphrase and your recovery key, your notes cannot be recovered. Labels, pin status, and timestamps are not encrypted.",
};
