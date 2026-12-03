/**
 * @file Help center page with searchable FAQ and support articles.
 *
 * @route /help
 * @access Public
 * @exports HelpCenter — Default page component for browsing and searching help articles.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Bot, Search, HelpCircle, Lock, Smartphone, Zap, Download, Upload, AlertCircle, CheckCircle, Key, RefreshCw, Mic, FileText, MessageCircle, BarChart3, QrCode, Trophy, Keyboard, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { BackToTop } from "@/components/ui/back-to-top";
import { securityClaims, SECURITY_LIMIT_TOPICS } from "@/content/securityClaims";
import { AGENT_CLI_COMMAND } from "@/lib/agentPackages";

interface HelpArticle {
  id: string;
  title: string;
  category: string;
  icon: LucideIcon;
  content: string;
  keywords: string[];
}

const LAST_UPDATED = "17 Februari 2026";

/**
 * Help center page component.
 *
 * Renders a searchable collection of help articles grouped by category.
 * Users can filter articles by typing in the search box; matching results
 * are shown in an accordion list with full article content.
 *
 * @route /help
 * @returns The HelpCenter page UI.
 */
const HelpCenter = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/help`;
  const title = "Pusat Bantuan - Satset Note-taking";
  const description = "Pusat bantuan Satset Note-taking. Temukan jawaban atas pertanyaan Anda, troubleshooting, dan panduan lengkap untuk menggunakan aplikasi — termasuk Telegram Bot, Obsidian Sync, Agen AI, OCR, dan fitur lainnya.";

  const helpArticles: HelpArticle[] = [
    {
      id: "getting-started",
      title: "Cara Memulai dengan Satset Note-taking",
      category: "Memulai",
      icon: Zap,
      keywords: ["mulai", "start", "pemula", "beginner", "signup", "daftar", "onboarding"],
      content: `
**Langkah-langkah memulai:**

**1. Daftar Akun**
- Klik "Get Started" atau "Sign In" di halaman beranda
- Masukkan email Anda yang valid
- Cek inbox email untuk link verifikasi (cek juga folder Spam)
- Klik link verifikasi untuk aktivasi akun

**2. Isi Survey Onboarding**
- Setelah verifikasi, Anda akan disambut dialog onboarding singkat
- Isi 6 langkah mini survey: peran, tujuan, level pengalaman, dan sumber penemuan
- Anda bisa melewati survey ini kapan saja

**3. Buat Catatan Pertama**
- Setelah login, klik tombol "+" atau tekan Ctrl+N (Cmd+N di Mac)
- Pilih mode editor: Plain Text atau Rich Text (WYSIWYG)
- Mulai menulis! Catatan otomatis tersimpan dan terenkripsi

**4. Ikuti Tour Interaktif (Desktop)**
- Di desktop (layar ≥ 1024px), tour interaktif 15 langkah akan membimbing Anda
- Tour menjelaskan setiap tombol toolbar dan fungsi sidebar
- Anda bisa melewati atau menghentikan tour kapan saja
- Untuk mengulang tour, kunjungi halaman ini dan klik "Mulai Tour Fitur"

**5. Eksplorasi Fitur Utama**
- **Pin**: Klik ikon pin untuk catatan penting
- **Archive**: Arsipkan catatan yang sudah selesai
- **Label**: Tambahkan label untuk organisasi (bisa AI-generated)
- **Search**: Cari catatan dengan Ctrl/Cmd + K
- **Dark Mode**: Toggle dengan Ctrl/Cmd + Shift + D
- **Telegram Bot**: Capture catatan dari mana saja via Telegram
- **Obsidian Sync**: Sinkronkan catatan ke vault Obsidian Anda
      `
    },
    {
      id: "rich-text-editor",
      title: "Editor Rich Text / WYSIWYG",
      category: "Fitur",
      icon: FileText,
      keywords: ["editor", "rich text", "wysiwyg", "toolbar", "formatting", "bold", "italic", "markdown"],
      content: `
**Editor Rich Text (sejak v2.3.0):**

**1. Dua Mode Editor**
- **Plain Text**: Editor minimalis untuk catatan cepat, mendukung Markdown
- **Rich Text (WYSIWYG)**: Toolbar visual lengkap — apa yang Anda lihat adalah hasilnya
- Beralih antar mode kapan saja; konversi Markdown ↔ HTML otomatis

**2. Toolbar Rich Text**
- **Format teks**: Bold, Italic, Underline, Strikethrough
- **Heading**: H1, H2, H3 untuk struktur dokumen
- **Daftar**: Bullet list, numbered list, checklist
- **Blok**: Blockquote, code block, horizontal rule
- **Link**: Sisipkan hyperlink
- **Undo/Redo**: Riwayat perubahan tersedia di kedua mode

**3. Markdown Support**
- Di mode Plain Text, tulis Markdown langsung
- Saat beralih ke Rich Text, Markdown otomatis dirender
- Saat kembali ke Plain Text, HTML dikonversi balik ke Markdown
- Sanitization otomatis untuk keamanan konten

**4. Tips Performa**
- Untuk dokumen panjang (>5000 kata), mode Plain Text lebih ringan
- Rich Text toolbar responsif — menyesuaikan ukuran layar
- Keyboard shortcut tetap bekerja di kedua mode
      `
    },
    {
      id: "telegram-integration",
      title: "Integrasi Telegram Bot",
      category: "Fitur",
      icon: MessageCircle,
      keywords: ["telegram", "bot", "chat", "capture", "inbox", "pairing", "kirim"],
      content: `
**Capture catatan dari mana saja via Telegram (sejak v1.5.0):**

**1. Setup & Pairing**
- Buka halaman Profile → Integrations
- Klik "Generate Kode Pairing" untuk mendapat kode pairing 6 karakter (berlaku 10 menit)
- Buka bot @SatsetSyncBot di Telegram, lalu kirim /start KODE
- Status berubah menjadi "Terhubung" jika berhasil

**2. Yang Bisa Dikirim**
- Pesan teks → masuk ke Inbox Satset (maksimal 10.000 karakter per pesan)
- Foto → teksnya dibaca AI hanya jika OCR foto Telegram sudah Anda nyalakan di halaman Integrations; tanpa itu foto hanya dicatat sebagai "foto diterima". Bot membaca versi foto terbesar sampai 1 MB, dan setiap foto memakai kuota foto ke teks bulanan Anda
- Pesan suara, audio, video, dan dokumen (file) belum didukung

**3. Foto dan Privasi**
- ${securityClaims.limits.telegram}

**4. Workflow Inbox**
- Pesan dari Telegram masuk ke Inbox (belum terenkripsi)
- Buka Inbox di web app
- Klik "Process All" untuk mengenkripsi dan memindahkan ke vault
- ⚠️ Proses inbox secara berkala untuk keamanan maksimal

**5. Bot Commands**
- /start KODE: hubungkan akun Satset
- /status: cek jumlah catatan di Inbox dan status OCR foto
- /logout: putus koneksi Telegram
- /help: bantuan singkat

**6. Troubleshooting Telegram**
- Kode pairing kedaluwarsa? Buat kode baru di halaman Integrations
- Pesan tidak masuk? Cek status koneksi dengan /status
- Teks foto tidak terbaca? Pastikan OCR foto Telegram aktif, kuota foto bulan ini belum habis, dan foto cukup jelas
- Keyboard shortcut Ctrl+Shift+I untuk buka inbox langsung
      `
    },
    {
      id: "obsidian-sync",
      title: "Obsidian Sync Plugin",
      category: "Fitur",
      icon: RefreshCw,
      keywords: ["obsidian", "sync", "plugin", "vault", "markdown", "sinkronisasi", "one-way"],
      content: `
**Sinkronisasi satu arah dari Satset ke Obsidian (sejak v1.7.0):**

**1. Cara Install Plugin**
- Download plugin dari repository satset-obsidian-sync
- Copy ke folder .obsidian/plugins/ di vault Anda
- Aktifkan plugin di Obsidian → Settings → Community Plugins
- Masukkan API Key Anda (generate di Profile → API Keys)
- Tentukan folder sinkronisasi di vault

**2. Cara Kerja Sync (Satset → Obsidian)**
- Catatan di Satset Web otomatis sync sebagai file .md di Obsidian
- Perubahan yang Anda buat di Obsidian tidak dikirim kembali ke Satset Web
- Label di Satset = tags di frontmatter Obsidian
- Title, content, labels, dan timestamps semua tersinkron

**3. Status Indikator**
- 🟢 Synced — Semua catatan sinkron
- 🟡 Syncing — Proses sinkronisasi berjalan
- 🔴 Error — Ada masalah, cek log
- ⚫ Offline — Tidak ada koneksi

**4. Conflict Resolution**
- Strategi default: last-write-wins
- Backup otomatis dibuat sebagai {title}.conflict.md
- Anda bisa review dan merge manual dari file conflict

**5. Selective Sync**
- Pilih folder spesifik untuk sync
- Exclude catatan yang diarsipkan
- Filter by tag/label

**6. Performa**
- ~100 catatan sync dalam ~2 detik
- Batch operations untuk efisiensi
- ⚠️ Gambar >1MB dalam catatan belum di-sync
- ⚠️ Plugin belum mendukung Obsidian Mobile
      `
    },
    {
      id: "agen-ai",
      title: "Agen AI (Claude Code, Codex, MCP)",
      category: "Fitur",
      icon: Bot,
      keywords: ["agen", "agent", "ai", "mcp", "claude", "codex", "opencode", "cursor", "inbox"],
      content: `
**Simpan catatan dari agen AI ke inbox Anda:**

**1. Cara Kerja**
- Agen seperti Claude Code, Codex, OpenCode, Cursor, Antigravity, Gemini CLI, dan VS Code Copilot bisa menyimpan catatan ke inbox agen Anda lewat MCP atau CLI
- Agen hanya bisa menulis: agen tidak bisa membaca, mencari, atau melihat daftar catatan Anda
- Catatan disegel di mesin agen dengan kunci publik inbox Anda, jadi server hanya menyimpan data terenkripsi
- Catatan menunggu sampai Anda mengimpornya dari lonceng notifikasi (bagian "Inbox agen")

**2. Syarat**
- Paket Pro atau Team
- Catatan sudah dibuka (passphrase enkripsi sudah dimasukkan) di web app
- Bun terpasang di mesin agen (lihat bun.sh)

**3. Cara Menghubungkan**
- Langkah 1: buka Profile → Integrations, lalu klik "Hubungkan agen" di kartu "Agen AI". String pairing hanya ditampilkan sekali dan bersifat rahasia karena berisi API key
- Langkah 2: di mesin agen, jalankan perintah berikut lalu tempelkan string pairing:
\`${AGENT_CLI_COMMAND} pair -\`
- Langkah 3: jalankan perintah berikut dan cocokkan sidik jari kunci inbox dengan yang tampil di kartu "Agen AI":
\`${AGENT_CLI_COMMAND} status\`
- Langkah 4: hubungkan harness agen (claude-code, codex, opencode, cursor, antigravity, gemini, atau vscode); tambahkan --project untuk konfigurasi di folder proyek saja:
\`${AGENT_CLI_COMMAND} init claude-code\`

**4. Jika Agen Ditolak**
- key_revoked, key_expired, invalid_key, atau inbox_key_rotated: hubungkan ulang agen
- Kunci inbox hanya bisa diganti saat inbox agen kosong, dan setelah itu setiap agen harus dihubungkan ulang
- Revoke API key "Agent" di Profile → API Keys untuk menghentikan agen tersebut

Panduan lengkap: [Panduan Agen AI](/panduan/agen-ai)
      `
    },
    {
      id: "file-upload-ocr",
      title: "Upload File & OCR Otomatis",
      category: "Fitur",
      icon: Upload,
      keywords: ["upload", "ocr", "foto", "gambar", "image", "pdf", "docx", "drag", "drop", "camera", "scan"],
      content: `
**Upload file dan ekstraksi teks otomatis (sejak v1.9.0):**

**1. Cara Upload**
- **Drag & Drop**: Seret file ke area editor
- **Klik**: Klik area upload untuk pilih file
- **Paste**: Copy gambar lalu Ctrl+V di editor
- **Mobile**: Akses kamera langsung atau pilih dari galeri

**2. Format yang Didukung**
- 🖼️ Gambar: .jpg, .png, .gif, .webp, .bmp
- 📄 Dokumen: .pdf, .docx, .xlsx, .pptx
- 📝 Teks: .txt, .md, .csv, .json, .xml, .html

**3. OCR Otomatis (Claude dari Anthropic)**
- Upload gambar → teks otomatis diekstrak
- ${securityClaims.limits.aiPhoto}
- Mendukung berbagai bahasa termasuk Indonesia dan Inggris
- Hasil OCR bisa langsung diedit di editor

**4. Document Processing**
- PDF: teks diekstrak dari semua halaman
- Word (.docx): konten dan formatting dasar dipertahankan
- Excel (.xlsx): data tabel dikonversi ke teks
- PowerPoint (.pptx): teks dari semua slide diekstrak

**5. Progress & Feedback**
- Progress bar saat upload
- Indikator tahap: uploading → processing → selesai
- ETA ditampilkan untuk file besar
- Error messages yang jelas jika format tidak didukung

**6. Batasan**
- Ukuran maksimal: 10MB per file (bot Telegram membaca foto sampai 1 MB, hanya jika OCR foto Telegram aktif)
- OCR accuracy tergantung kualitas gambar
- Tulisan tangan mungkin kurang akurat dibanding teks cetak
      `
    },
    {
      id: "audio-memos",
      title: "Catatan Suara & Transkripsi",
      category: "Fitur",
      icon: Mic,
      keywords: ["audio", "suara", "rekam", "recording", "voice", "whisper", "transcription", "transkripsi"],
      content: `
**Rekam suara dan transkripsi otomatis (sejak v1.1.0, ditingkatkan v2.2.0):**

**1. Cara Merekam**
- Klik tombol mikrofon (floating audio button) di editor
- Mulai bicara — rekaman langsung berjalan
- Klik lagi untuk berhenti dan simpan
- Rekaman otomatis diproses untuk transkripsi

**2. Transkripsi Otomatis (OpenAI Whisper)**
- Setelah rekaman selesai, audio dikirim ke Whisper API
- Teks hasil transkripsi otomatis dimasukkan ke catatan
- Mendukung Bahasa Indonesia dan banyak bahasa lainnya
- Anda bisa edit hasil transkripsi setelahnya

**3. Platform Support**
- ✅ Desktop browsers (Chrome, Firefox, Edge, Safari)
- ✅ Mobile browsers (Chrome Android, Safari iOS)
- ✅ PWA mode
- ⚠️ Perlu izin akses mikrofon dari browser

**4. Tips Penggunaan**
- Gunakan di ruangan tenang untuk akurasi terbaik
- Bicara dengan jelas dan kecepatan normal
- Rekaman pendek (< 5 menit) menghasilkan transkripsi lebih cepat
- Cek dan koreksi hasil transkripsi sebelum menyimpan
      `
    },
    {
      id: "api-key-management",
      title: "Manajemen API Key",
      category: "Fitur",
      icon: Key,
      keywords: ["api", "key", "token", "generate", "revoke", "obsidian", "integrasi"],
      content: `
**Kelola API key untuk integrasi (sejak v1.6.0):**

**1. Untuk Apa API Key?**
- Menghubungkan Obsidian Sync Plugin dengan akun Satset Anda
- Autentikasi integrasi pihak ketiga
- Setiap key bisa diberi nama sesuai tujuan (misal: "Obsidian Desktop")

**2. Cara Generate API Key**
- Buka Profile → API Keys
- Klik "Generate New Key"
- Beri nama/label untuk key tersebut
- Salin key yang muncul — key hanya ditampilkan SEKALI
- Simpan key di tempat aman (misalnya password manager)

**3. Keamanan API Key**
- Key di-hash dengan bcrypt — plaintext tidak tersimpan di database
- Key ditampilkan dalam format masked: sk_live_a1b2...o5p6
- Setiap key mencatat kapan terakhir digunakan (usage tracking)
- Key lama bisa di-regenerate dengan grace period 5 menit

**4. Revoke / Hapus Key**
- Buka Profile → API Keys
- Klik "Revoke" pada key yang ingin dihapus
- Key langsung tidak bisa digunakan setelah di-revoke
- ⚠️ Integrasi yang menggunakan key tersebut akan berhenti bekerja

**5. Best Practices**
- Gunakan key berbeda untuk tiap device/integrasi
- Revoke key yang tidak digunakan
- Jangan pernah share key di tempat publik
- Regenerate key secara berkala
      `
    },
    {
      id: "statistics-dashboard",
      title: "Dashboard Statistik",
      category: "Fitur",
      icon: BarChart3,
      keywords: ["statistik", "stats", "grafik", "graph", "streak", "word count", "aktivitas", "dashboard"],
      content: `
**Pantau produktivitas menulis Anda (sejak v2.1.0):**

**1. Fitur Dashboard**
- **Activity Graph**: Visualisasi aktivitas menulis harian/mingguan
- **Word Count Trends**: Grafik perkembangan jumlah kata dari waktu ke waktu
- **Label Distribution**: Sebaran label/tag di seluruh catatan Anda
- **Streak Tracking**: Hitung hari berturut-turut Anda menulis

**2. Cara Mengakses**
- Klik ikon statistik di sidebar atau navigasi profil
- Dashboard menampilkan ringkasan aktivitas Anda
- Data diperbarui secara real-time

**3. Metrik yang Dilacak**
- Jumlah catatan total
- Kata yang ditulis hari ini / minggu ini / bulan ini
- Streak menulis terpanjang
- Label paling sering digunakan
- Waktu paling produktif (berdasarkan pola aktivitas)
      `
    },
    {
      id: "leaderboard",
      title: "Leaderboard & Komunitas",
      category: "Fitur",
      icon: Trophy,
      keywords: ["leaderboard", "community", "ranking", "achievements", "tantangan", "kompetisi"],
      content: `
**Kompetisi menulis dengan pengguna lain (sejak v2.5.0):**

**1. Apa itu Leaderboard?**
- Ranking penulis berdasarkan aktivitas dan pencapaian
- Achievements dan tantangan menulis untuk motivasi
- Lihat peringkat Anda dibanding pengguna lain

**2. Cara Mengakses**
- Buka menu profil → Leaderboard
- Atau akses langsung di navigasi utama

**3. Fitur Leaderboard**
- Ranking penulis aktif
- Badge dan achievements
- Tantangan menulis berkala
- Avatar ditampilkan dari profil Anda (fallback: initials)

**4. Privasi**
- Hanya display name dan avatar yang terlihat publik
- Konten catatan Anda TIDAK pernah terlihat di leaderboard
- Anda bisa mengatur visibilitas profil di pengaturan
      `
    },
    {
      id: "session-transfer",
      title: "Transfer Sesi via QR Code",
      category: "Fitur",
      icon: QrCode,
      keywords: ["qr", "code", "transfer", "session", "sesi", "device", "perangkat", "login"],
      content: `
**Login di device lain tanpa ketik ulang password (sejak v2.2.0):**

**1. Cara Kerja**
- Di device yang sudah login, buka Profile → Transfer Session
- QR code akan ditampilkan
- Di device baru, buka halaman login Satset
- Pilih "Scan QR Code" dan scan kode dari device pertama
- Sesi langsung aktif di device baru — tanpa input email/password

**2. Keamanan**
- QR code berlaku singkat (beberapa menit)
- Satu kode hanya bisa digunakan sekali
- Sesi baru tetap independent (logout di satu device tidak mempengaruhi yang lain)

**3. Kapan Digunakan?**
- Pindah dari laptop ke HP dengan cepat
- Login di browser baru tanpa ingat password
- Demo akun di perangkat sementara

**4. Alternatif**
- Jika QR code tidak bisa di-scan, gunakan login biasa via email
- Cookie-based session juga tersedia jika browser mendukung
      `
    },
    {
      id: "login-issues",
      title: "Troubleshooting: Masalah Login",
      category: "Troubleshooting",
      icon: AlertCircle,
      keywords: ["login", "masuk", "gagal", "failed", "error", "tidak bisa", "password"],
      content: `
**Masalah Umum Login:**

**1. Email Verifikasi Tidak Diterima**
- Cek folder Spam/Junk email Anda
- Tunggu 5-10 menit (kadang ada delay)
- Request ulang email verifikasi
- Pastikan email yang dimasukkan benar

**2. Link Verifikasi Expired**
- Link verifikasi berlaku 24 jam
- Request email verifikasi baru di halaman login
- Gunakan link terbaru yang diterima

**3. Tidak Bisa Login Setelah Verifikasi**
- Clear browser cache dan cookies
- Coba browser lain atau incognito mode
- Pastikan tidak ada adblocker yang memblokir
- Coba reset password jika perlu

**4. Session Expired / Logout Terus**
- Accept cookies di browser Anda
- Disable strict tracking prevention
- Pastikan browser tidak auto-delete cookies
- Session berlaku 7 hari — setelah itu perlu login ulang

**5. Error "Invalid Credentials"**
- Pastikan email dan password benar
- Cek CAPS LOCK tidak aktif
- Reset password jika lupa
- Contact support: iwan@belajarcarabelajar.com

**6. Alternatif Login Cepat**
- Gunakan fitur Transfer Sesi via QR Code jika sudah login di device lain
- Lihat artikel "Transfer Sesi via QR Code" di halaman ini
      `
    },
    {
      id: "sync-issues",
      title: "Troubleshooting: Masalah Sinkronisasi",
      category: "Troubleshooting",
      icon: RefreshCw,
      keywords: ["sync", "sinkronisasi", "tidak sync", "not syncing", "hilang", "missing"],
      content: `
**Mengatasi Masalah Sync:**

**1. Catatan Tidak Muncul di Device Lain**
- Pastikan login dengan email yang sama di semua device
- Refresh browser (F5 atau Ctrl+R)
- Tunggu beberapa detik untuk sync selesai
- Cek koneksi internet Anda

**2. Catatan Lama Tidak Update**
- Force refresh dengan Ctrl+Shift+R (hard refresh)
- Clear browser cache
- Logout dan login kembali
- Pastikan tidak ada conflict dengan catatan offline

**3. Conflict: Catatan Berbeda di Device Berbeda**
- Buka catatan yang conflict
- Copy konten penting dari kedua versi
- Pilih versi yang ingin disimpan
- Paste konten yang di-copy jika perlu

**4. Obsidian Sync Tidak Berjalan**
- Cek status indikator plugin (🟢/🟡/🔴/⚫)
- Pastikan API Key valid dan belum di-revoke
- Cek koneksi internet
- Restart plugin atau Obsidian jika perlu
- Lihat file .conflict.md untuk catatan dengan conflict

**5. Tips Mencegah Masalah Sync**
- Selalu gunakan versi terbaru aplikasi
- Jangan force close saat sedang sync
- Export backup secara berkala
- Stay logged in untuk auto-sync background
- Hindari edit catatan yang sama di multiple devices bersamaan
      `
    },
    {
      id: "encryption-explained",
      title: "Memahami Client-Side Encryption",
      category: "Keamanan",
      icon: Lock,
      keywords: ["enkripsi", "encryption", "keamanan", "security", "privacy", "aman", "client-side", "pbkdf2"],
      content: `
**Cara Kerja Client-Side Encryption di Satset:**

**1. Apa yang Dienkripsi?**
${securityClaims.summary}

**2. Bagaimana Melindungi Anda?**
- ✅ Judul dan isi catatan dienkripsi dengan AES-GCM 256-bit sebelum meninggalkan browser Anda
- ✅ Server hanya menyimpan ciphertext dan kunci yang terbungkus
- ✅ Passphrase enkripsi dan kunci pemulihan tidak pernah dikirim ke server
- ✅ HTTPS/TLS melindungi data saat transit

**3. Kunci Enkripsi**
- Anda membuat passphrase enkripsi, terpisah dari password login
- Kunci dari passphrase diturunkan dengan PBKDF2-SHA256 (600.000 iterasi) dan membuka kunci data Anda
- Kunci data disimpan di IndexedDB perangkat sebagai kunci non-extractable
- Kunci pemulihan yang ditampilkan sekali membuka kunci data jika passphrase terlupa

**4. Batasan**
${SECURITY_LIMIT_TOPICS.map((topic) => `- ${securityClaims.limits[topic]}`).join("\n")}

**5. Apa yang TIDAK Terenkripsi?**
- ${securityClaims.notEncrypted}
- Data profil dan avatar

**6. Trade-off**
- Reset password login tidak membuka catatan; yang membukanya adalah passphrase enkripsi atau kunci pemulihan
- Admin tidak bisa mereset passphrase enkripsi Anda
- Simpan kunci pemulihan dan lakukan export backup secara berkala

Lihat detail teknis di halaman **[Security Deep Dive](/security)**
      `
    },
    {
      id: "export-import",
      title: "Export & Import Catatan",
      category: "Fitur",
      icon: Download,
      keywords: ["export", "import", "backup", "download", "upload", "transfer"],
      content: `
**Export Catatan (Backup):**

**1. Export Single Note**
- Buka catatan yang ingin di-export
- Klik menu (3 titik) di toolbar
- Pilih "Export Note"
- File .md (Markdown) akan ter-download

**2. Export All Notes**
- Buka sidebar
- Klik menu (3 titik) di header sidebar
- Pilih "Export All Notes"
- Semua catatan akan di-download sebagai 1 file .md
- Separator "---" antar catatan

**3. Format Export**
- Markdown (.md) format
- Formatting lengkap dipertahankan (bold, italic, heading, list, dll.)
- Termasuk title dan content
- Kompatibel dengan Obsidian, Notion, dan editor Markdown lainnya

**Import Catatan:**

**1. Import dari File**
- Klik tombol "Import" di toolbar
- Pilih file .txt atau .md dari komputer
- Catatan baru akan dibuat dengan konten dari file

**2. Import via Telegram**
- Kirim pesan teks ke Telegram Bot, atau foto bila OCR foto Telegram sudah Anda nyalakan
- Pesan suara dan dokumen (file) belum didukung
- Pesan masuk ke Inbox; proses inbox untuk membuat catatan terenkripsi

**3. Obsidian Sync tidak mengimpor**
- Plugin Obsidian Sync hanya mengirim catatan dari Satset ke Obsidian (satu arah)
- File .md di vault Obsidian tidak masuk ke Satset; pakai Import dari File di atas

**Tips Backup:**
- Export berkala (mingguan/bulanan)
- Simpan backup di cloud (Google Drive, Dropbox)
- Rename file dengan tanggal (backup-2026-02-17.md)
- Test restore sesekali untuk memastikan backup valid
- Alternatif: gunakan Obsidian Sync sebagai backup otomatis
      `
    },
    {
      id: "labels-organization",
      title: "Menggunakan Labels untuk Organisasi",
      category: "Fitur",
      icon: CheckCircle,
      keywords: ["label", "tag", "organize", "category", "filter", "sort", "ai"],
      content: `
**Panduan Labels:**

**1. Menambah Label**

**Manual:**
- Buka note editor
- Klik "Add Label" di toolbar
- Ketik nama label (tanpa #)
- Tekan Enter

**AI-Generated (sejak v1.2.0):**
- Klik icon "sparkle" (✨) di toolbar
- AI (Claude dari Anthropic) akan analisa konten dan suggest labels
- Pilih label yang cocok atau edit sesuai keinginan

**2. Best Practices Labels**
- Gunakan label konsisten (lowercase, singular)
- Max 3-5 label per catatan
- Nama label singkat dan jelas
- Contoh: "work", "personal", "ideas", "urgent"

**3. Filter by Label**
- Klik label di sidebar untuk filter
- Hanya catatan dengan label tersebut yang muncul
- Klik "All Notes" untuk clear filter

**4. Label → Obsidian Tags**
- Jika menggunakan Obsidian Sync, label otomatis menjadi tags di frontmatter
- Perubahan tag di Obsidian tidak mengubah label di Satset

**5. Search + Label**
Combine search dengan filter label:
- Filter by label terlebih dahulu
- Gunakan Ctrl/Cmd + K untuk search dalam hasil filter
      `
    },
    {
      id: "keyboard-shortcuts",
      title: "Keyboard Shortcuts Lengkap",
      category: "Fitur",
      icon: Keyboard,
      keywords: ["shortcut", "keyboard", "hotkey", "quick", "fast", "cepat"],
      content: `
**Keyboard Shortcuts (diperbarui v2.6.0):**

**Navigasi:**
- \`Ctrl/Cmd + K\`: Focus ke search input
- \`Ctrl/Cmd + /\`: Tampilkan daftar shortcuts
- \`Esc\`: Tutup modal/dialog
- \`Ctrl+Shift+I\`: Buka Inbox (Telegram)

**Aksi Catatan:**
- \`Ctrl/Cmd + N\`: Catatan baru
- \`Ctrl/Cmd + S\`: Save (auto-save sudah aktif)
- \`Ctrl/Cmd + D\`: Delete catatan (dengan konfirmasi)
- \`Ctrl/Cmd + E\`: Export catatan saat ini
- \`Ctrl/Cmd + P\`: Toggle pin catatan

**Editing (Mode Rich Text):**
- \`Ctrl/Cmd + B\`: Bold
- \`Ctrl/Cmd + I\`: Italic
- \`Ctrl/Cmd + U\`: Underline
- \`Ctrl/Cmd + Z\`: Undo
- \`Ctrl/Cmd + Y\`: Redo
- \`Ctrl/Cmd + A\`: Select all

**UI:**
- \`Ctrl/Cmd + Shift + D\`: Toggle dark mode
- \`Ctrl/Cmd + Shift + F\`: Toggle fullscreen
- \`F11\`: Browser fullscreen

**Search:**
- \`Ctrl/Cmd + K\`: Focus search box
- \`Enter\`: Buka hasil pertama
- \`↑↓\`: Navigasi hasil pencarian

**Tips:**
- Shortcuts bekerja secara global
- Di macOS, gunakan Cmd sebagai pengganti Ctrl
- Lihat [Panduan Pemula](/beginner-guide) untuk tutorial visual
      `
    },
    {
      id: "mobile-usage",
      title: "Menggunakan Satset di Mobile",
      category: "Memulai",
      icon: Smartphone,
      keywords: ["mobile", "hp", "handphone", "android", "ios", "phone", "smartphone"],
      content: `
**Panduan Mobile:**

**1. Akses via Browser**
Satset adalah web app, buka di browser mobile:
- Chrome (Android): Buka https://satset.belajarcarabelajar.com
- Safari (iOS): Buka URL yang sama
- Login dengan akun yang sama seperti di desktop

**2. Install sebagai PWA (Progressive Web App)**

**Android (Chrome):**
- Buka Satset di Chrome
- Tap menu (3 titik) → "Add to Home Screen"
- Icon akan muncul di home screen
- Buka seperti native app

**iOS (Safari):**
- Buka Satset di Safari
- Tap tombol Share → "Add to Home Screen"
- Beri nama dan tap "Add"
- Icon muncul di home screen

**3. Fitur Mobile**
- ✅ Full functionality seperti desktop
- ✅ Auto-sync dengan desktop
- ✅ Offline access (setelah load pertama)
- ✅ Dark mode support
- ✅ Touch-friendly UI
- ✅ Camera upload untuk OCR langsung
- ✅ Audio recording dan transkripsi
- ✅ Telegram Bot berfungsi di semua platform

**4. Tips Mobile**
- Gunakan floating menu untuk quick actions
- Swipe untuk show/hide sidebar
- Upload foto langsung dari kamera untuk OCR
- Voice input via fitur audio memo bawaan Satset
- Gunakan Telegram Bot untuk capture cepat saat mobile

**5. Keterbatasan Mobile**
- Tour interaktif hanya tersedia di desktop (layar ≥ 1024px)
- Obsidian Sync Plugin belum mendukung Obsidian Mobile
- Rich text toolbar mungkin lebih compact di layar kecil
      `
    },
    {
      id: "account-security",
      title: "Keamanan Akun & Best Practices",
      category: "Keamanan",
      icon: Lock,
      keywords: ["security", "keamanan", "password", "account", "akun", "protect"],
      content: `
**Menjaga Keamanan Akun:**

**1. Password Best Practices**
- Gunakan password unik & kuat (min 12 karakter)
- Kombinasi huruf besar/kecil, angka, simbol
- Jangan reuse password dari situs lain
- Gunakan password manager (Bitwarden, 1Password)

**2. Email Security**
- Gunakan email dengan 2FA enabled
- Email adalah recovery method utama
- Update email jika berubah
- Jangan share access email

**3. API Key Security**
- Jangan pernah share API key secara publik
- Gunakan key berbeda untuk tiap integrasi
- Revoke key yang tidak digunakan di Profile → API Keys
- Key di-hash dengan bcrypt di server — plaintext tidak tersimpan

**4. Telegram Pairing Security**
- Kode pairing berlaku hanya 10 menit
- Logout dari Telegram jika device hilang (/logout)
- Pesan inbox belum terenkripsi — proses secara berkala

**5. Session Management**
- Session berlaku 7 hari (auto-logout)
- Logout manual jika ganti device
- Clear cookies = logout (perlu login ulang)
- Transfer sesi via QR Code jika perlu login cepat di device baru

**6. Data Recovery**
⚠️ **Karena Client-Side Encryption, kami tidak bisa reset data Anda!**
- Jika lupa password → tidak bisa recover catatan terenkripsi
- Export backup adalah satu-satunya cara recovery
- Obsidian Sync bisa menjadi backup tambahan (file .md di vault)

**7. Red Flags**
🚨 Segera contact support jika:
- Ada login dari device/location tidak dikenal
- Email berubah tanpa Anda lakukan
- Catatan hilang/berubah tanpa sebab
- Menerima email suspicious mengatasnamakan Satset

**Contact Security Issues:**
Email: iwan@belajarcarabelajar.com
Subject: [SECURITY] Your Issue
      `
    },
    {
      id: "offline-mode",
      title: "Offline Mode & Sync",
      category: "Fitur",
      icon: RefreshCw,
      keywords: ["offline", "no internet", "sync", "cache", "connection"],
      content: `
**Offline Functionality:**

**1. Apa yang Bisa Offline?**
✅ Baca catatan yang sudah di-load
✅ Edit catatan existing
✅ Buat catatan baru
✅ Search catatan yang sudah di-cache (client-side filtering)
❌ Sync ke server (perlu internet)
❌ AI features — label suggestion, title generation (perlu internet)
❌ OCR dan transkripsi audio (perlu internet)
❌ Telegram inbox processing (perlu internet)

**2. Cara Kerja Offline Mode**
- Catatan ter-cache di browser saat pertama load
- Edits disimpan di local storage
- Auto-sync saat internet kembali
- No data loss (selama tidak clear browser data)

**3. Mengaktifkan Offline Access**
Offline mode otomatis aktif:
- Buka aplikasi online sekali
- Load catatan yang ingin diakses
- Sekarang bisa diakses offline
- Install PWA untuk pengalaman offline terbaik

**4. Sync Setelah Offline**
- Reconnect internet
- Refresh aplikasi (atau tunggu auto-refresh)
- Edits offline akan auto-sync ke server
- Resolve conflicts jika ada

**5. Limitations**
- Tidak semua catatan ter-cache (tergantung yang pernah dibuka)
- Cache dibersihkan jika storage penuh
- Pinned notes di-cache otomatis via stale-while-revalidate
      `
    }
  ];

  const filteredArticles = searchQuery.trim() === ""
    ? helpArticles
    : helpArticles.filter(article => {
      const query = searchQuery.toLowerCase();
      return (
        article.title.toLowerCase().includes(query) ||
        article.content.toLowerCase().includes(query) ||
        article.keywords.some(keyword => keyword.includes(query)) ||
        article.category.toLowerCase().includes(query)
      );
    });

  const categories = [...new Set(helpArticles.map(a => a.category))];

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="index, follow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />

        {/* Structured Data - FAQPage */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "name": title,
            "description": description,
            "url": pageUrl,
            "dateModified": "2026-02-17",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "Bagaimana cara memulai dengan Satset Note-taking?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Daftar akun dengan email, verifikasi melalui link yang dikirim ke inbox, isi survey onboarding singkat, lalu mulai buat catatan pertama. Di desktop, ikuti tour interaktif 15 langkah untuk mengenal semua fitur."
                }
              },
              {
                "@type": "Question",
                "name": "Apa itu Client-Side Encryption di Satset?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": `Client-Side Encryption berarti judul dan isi catatan Anda dienkripsi di perangkat (browser) Anda menggunakan AES-GCM 256-bit sebelum dikirim ke server. ${securityClaims.summary}`
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara menggunakan Telegram Bot di Satset?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Buka Profile → Integrations, hubungkan Telegram dengan kode pairing 6 karakter, lalu kirim pesan teks ke bot Telegram, atau foto bila OCR foto Telegram sudah Anda nyalakan; pesan suara dan dokumen belum didukung. Pesan masuk ke Inbox dan bisa diproses menjadi catatan terenkripsi."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara sinkronisasi Satset dengan Obsidian?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Install plugin satset-obsidian-sync di vault Obsidian Anda, masukkan API Key dari Profile → API Keys, dan tentukan folder sinkronisasi. Catatan dikirim satu arah dari Satset ke Obsidian sebagai file .md."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara menggunakan Satset di HP atau mobile?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Buka satset.belajarcarabelajar.com di browser mobile. Anda juga bisa install sebagai PWA: di Chrome tap menu lalu Add to Home Screen, di Safari tap Share lalu Add to Home Screen. Fitur lengkap termasuk kamera OCR dan audio recording tersedia."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara upload file dan OCR di Satset?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Drag-and-drop file ke editor, paste gambar dengan Ctrl+V. Teks dari gambar dibaca oleh Claude dari Anthropic setelah Anda menyetujui pengiriman foto, dan Satset tidak menyimpan foto itu. PDF, DOCX, XLSX, dan PPTX juga didukung."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara export dan backup catatan?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Klik menu (3 titik) di toolbar lalu Export Note, atau Export All Notes dari sidebar. File di-download dalam format Markdown (.md). Alternatif backup: Obsidian Sync sebagai backup otomatis."
                }
              },
              {
                "@type": "Question",
                "name": "Apa yang harus dilakukan jika tidak bisa login?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Cek folder Spam untuk email verifikasi, clear browser cache dan cookies, coba browser lain atau incognito mode. Alternatif: gunakan Transfer Sesi via QR Code dari device lain. Hubungi support di iwan@belajarcarabelajar.com."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara merekam catatan suara?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Klik tombol mikrofon di editor untuk mulai merekam. Setelah selesai, audio otomatis ditranskripsi menggunakan OpenAI Whisper. Hasil transkripsi langsung dimasukkan ke catatan dan bisa diedit."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana cara transfer login ke device lain?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Di device yang sudah login, buka Profile → Transfer Session untuk menampilkan QR code. Di device baru, scan QR code tersebut di halaman login. Sesi langsung aktif tanpa perlu input email dan password."
                }
              }
            ]
          })}
        </script>
      </Helmet>

      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex items-center gap-4 mb-8">
              <Button
                aria-label="Halaman sebelumnya"
                variant="ghost"
                size="icon"
                onClick={() => navigate(-1)}
                className="h-10 w-10"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold flex items-center gap-2">
                  <HelpCircle className="h-8 w-8 text-blue-600" />
                  Pusat Bantuan
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Temukan jawaban untuk pertanyaan Anda
                </p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  Terakhir diperbarui: {LAST_UPDATED}
                </p>
              </div>
            </div>

            {/* Search Bar */}
            <Card className="mb-8">
              <CardContent className="pt-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                  <Input
                    type="text"
                    placeholder="Cari artikel bantuan... (contoh: telegram, obsidian, login, encryption)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 pr-4 py-3 text-base"
                  />
                </div>
                {searchQuery && (
                  <p className="text-sm text-gray-500 mt-2">
                    Ditemukan {filteredArticles.length} artikel
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Quick Links */}
            {!searchQuery && (
              <div className="grid md:grid-cols-4 gap-4 mb-8">
                <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setSearchQuery("memulai")}>
                  <CardHeader>
                    <Zap className="h-8 w-8 text-blue-600 mb-2" />
                    <CardTitle className="text-lg">Memulai</CardTitle>
                    <CardDescription>Panduan untuk user baru</CardDescription>
                  </CardHeader>
                </Card>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setSearchQuery("fitur")}>
                  <CardHeader>
                    <FileText className="h-8 w-8 text-purple-600 mb-2" />
                    <CardTitle className="text-lg">Fitur</CardTitle>
                    <CardDescription>Semua fitur aplikasi</CardDescription>
                  </CardHeader>
                </Card>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setSearchQuery("troubleshooting")}>
                  <CardHeader>
                    <AlertCircle className="h-8 w-8 text-orange-600 mb-2" />
                    <CardTitle className="text-lg">Troubleshooting</CardTitle>
                    <CardDescription>Solusi masalah umum</CardDescription>
                  </CardHeader>
                </Card>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setSearchQuery("keamanan")}>
                  <CardHeader>
                    <Lock className="h-8 w-8 text-green-600 mb-2" />
                    <CardTitle className="text-lg">Keamanan</CardTitle>
                    <CardDescription>Keamanan & privasi</CardDescription>
                  </CardHeader>
                </Card>
              </div>
            )}

            {/* Product Tour Feature */}
            {!searchQuery && (
              <Card className="mb-8 bg-linear-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950 border-2 border-blue-300 dark:border-blue-700">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100">
                    <HelpCircle className="h-6 w-6" />
                    Pelajari Fitur dengan Tour Interaktif
                  </CardTitle>
                  <CardDescription className="text-blue-800 dark:text-blue-200">
                    Ikuti panduan langkah demi langkah untuk memahami semua fitur toolbar editor catatan Anda. Tour interaktif 15 langkah akan menjelaskan setiap tombol dan fungsinya.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    onClick={() => {
                      try {
                        localStorage.setItem('satset_tour_completed', 'false');
                      } catch {
                        // Ignore localStorage errors
                      }
                      navigate('/app');
                    }}
                    className="w-full md:w-auto bg-blue-600 hover:bg-blue-700 text-white"
                    size="lg"
                  >
                    🎯 Mulai Tour Fitur
                  </Button>
                  <p className="text-sm text-blue-700 dark:text-blue-300 mt-3">
                    💡 <strong>Tips:</strong> Tour hanya tersedia di desktop (layar lebar ≥ 1024px). Anda dapat melewati atau menghentikan tour kapan saja.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Articles by Category */}
            {categories.map(category => {
              const categoryArticles = filteredArticles.filter(a => a.category === category);
              if (categoryArticles.length === 0) return null;

              return (
                <div key={category} className="mb-8">
                  <h2 className="text-2xl font-bold mb-4">{category}</h2>
                  <Accordion type="single" collapsible className="space-y-2">
                    {categoryArticles.map(article => (
                      <AccordionItem key={article.id} value={article.id} className="border rounded-lg px-4 bg-white dark:bg-gray-800">
                        <AccordionTrigger className="hover:no-underline">
                          <div className="flex items-center gap-3 text-left">
                            <article.icon className="h-5 w-5 text-blue-600 shrink-0" />
                            <span className="font-semibold">{article.title}</span>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent>
                          <div className="prose dark:prose-invert max-w-none pt-4">
                            {article.content.split('\n').map((line, i) => {
                              const renderWithBold = (text: string) => {
                                const parts = text.split(/(\*\*.*?\*\*)/g);
                                return parts.map((part, idx) => {
                                  if (part.startsWith('**') && part.endsWith('**')) {
                                    return <strong key={idx}>{part.replace(/\*\*/g, '')}</strong>;
                                  }
                                  return part;
                                });
                              };

                              if (line.startsWith('**') && line.endsWith('**') && !line.includes(':')) {
                                return <h3 key={i} className="font-bold text-lg mt-4 mb-2">{line.replace(/\*\*/g, '')}</h3>;
                              }

                              if (line.startsWith('- ')) {
                                const content = line.substring(2);
                                return <li key={i} className="ml-6 list-disc">{renderWithBold(content)}</li>;
                              }

                              if (line.trim() === '') {
                                return <br key={i} />;
                              }

                              if (line.includes('[') && line.includes('](')) {
                                const parts = line.split(/(\[.*?\]\(.*?\))/g);
                                return (
                                  <p key={i} className="mb-2">
                                    {parts.map((part, j) => {
                                      const linkMatch = part.match(/\[(.*?)\]\((.*?)\)/);
                                      if (linkMatch) {
                                        return (
                                          <a
                                            key={j}
                                            href={linkMatch[2]}
                                            className="text-blue-600 hover:underline"
                                            onClick={(e) => {
                                              e.preventDefault();
                                              navigate(linkMatch[2]);
                                            }}
                                          >
                                            {linkMatch[1]}
                                          </a>
                                        );
                                      }
                                      return renderWithBold(part);
                                    })}
                                  </p>
                                );
                              }

                              if (line.startsWith('⚠️') || line.startsWith('✅') || line.startsWith('❌') || line.startsWith('🚨')) {
                                return <p key={i} className="mb-2 font-medium">{renderWithBold(line)}</p>;
                              }

                              if (line.includes('`')) {
                                const parts = line.split(/(`[^`]+`)/g);
                                return (
                                  <p key={i} className="mb-2">
                                    {parts.map((part, idx) => {
                                      if (part.startsWith('`') && part.endsWith('`')) {
                                        return <code key={idx} className="bg-gray-100 dark:bg-gray-800 px-1 py-0.5 rounded text-sm">{part.slice(1, -1)}</code>;
                                      }
                                      return renderWithBold(part);
                                    })}
                                  </p>
                                );
                              }

                              return <p key={i} className="mb-2">{renderWithBold(line)}</p>;
                            })}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </div>
              );
            })}

            {/* No Results */}
            {filteredArticles.length === 0 && (
              <Card>
                <CardContent className="pt-8 pb-8 text-center">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold mb-2">Artikel tidak ditemukan</h3>
                  <p className="text-gray-600 dark:text-gray-400 mb-4">
                    Coba kata kunci lain atau hubungi support
                  </p>
                  <Button onClick={() => setSearchQuery("")}>Clear Search</Button>
                </CardContent>
              </Card>
            )}

            {/* Contact Support */}
            <Card className="mt-8 border-2 border-blue-200 dark:border-blue-800">
              <CardHeader>
                <CardTitle>Masih Butuh Bantuan?</CardTitle>
                <CardDescription>
                  Jika Anda tidak menemukan jawaban yang Anda cari, jangan ragu untuk menghubungi kami.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  <strong>Email Support:</strong>{' '}
                  <a href="mailto:iwan@belajarcarabelajar.com" className="text-blue-600 hover:underline">
                    iwan@belajarcarabelajar.com
                  </a>
                </p>
                <p className="text-gray-700 dark:text-gray-300">
                  <strong>Response Time:</strong> 24-48 jam (hari kerja)
                </p>
                <div className="flex flex-wrap gap-3 mt-4">
                  <Button variant="outline" onClick={() => navigate('/beginner-guide')}>
                    Panduan Pemula
                  </Button>
                  <Button variant="outline" onClick={() => navigate('/security')}>
                    Security Guide
                  </Button>
                  <Button variant="outline" onClick={() => navigate('/status')}>
                    System Status
                  </Button>
                  <Button variant="outline" onClick={() => navigate('/changelog')}>
                    Changelog
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Back Button */}
            <div className="flex justify-center mt-8">
              <Button onClick={() => navigate('/')} size="lg">
                Kembali ke Beranda
              </Button>
            </div>
          </div>
        </div>
      </div>
      <BackToTop />
    </>
  );
};

export default HelpCenter;
