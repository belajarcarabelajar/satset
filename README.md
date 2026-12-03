# Satset Notetaking

> **Aplikasi catatan dengan judul dan isi terenkripsi di perangkat (E2EE berbasis passphrase), forum komunitas, offline-first PWA, integrasi Telegram, sinkronisasi Obsidian, dan dukungan multi-platform.**

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-61DAFB?style=flat&logo=react&logoColor=black)](https://reactjs.org/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-F38020?style=flat&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare%20D1-F38020?style=flat&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Latest Release](https://img.shields.io/github/v/release/belajarcarabelajar/satset)](https://github.com/belajarcarabelajar/satset/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](./LICENSE)

## 📖 Deskripsi

**Satset Notetaking** adalah aplikasi pencatatan modern yang dirancang dengan fokus pada privasi, keamanan, dan kemudahan akses. Judul dan isi catatan dienkripsi di perangkat pengguna dengan AES-GCM 256-bit memakai kunci yang dibuka oleh passphrase enkripsi, terpisah dari password login (E2EE, dengan batasan yang dijelaskan di [Keamanan & Enkripsi](#-keamanan--enkripsi)). Aplikasi ini dilengkapi dengan:

- **AI Content Generation** untuk ringkasan, perbaikan penulisan, judul, dan label otomatis
- **E2E Encrypted Note Sharing & Team Collaboration** untuk berbagi catatan dengan aman
- **Team Workspace Dashboard** untuk manajemen kolaborator dan role admin tim
- **Blog & CMS Layer** untuk penulisan dan publikasi artikel dengan WYSIWYG editor
- **Forum Komunitas** untuk diskusi dan kolaborasi antar pengguna
- **PWA Offline-First** dengan IndexedDB dan background sync untuk akses tanpa internet
- **Integrasi Telegram** untuk input cepat dari mana saja
- **Sinkronisasi Obsidian** untuk manajemen pengetahuan
- **Personal Analytics** untuk tracking kebiasaan mencatat
- **Leaderboard & Gamifikasi** untuk motivasi menulis konsisten

---

## 🎯 Untuk Siapa?

Satset dirancang untuk digunakan secara **modular** — Anda hanya perlu menggunakan fitur yang relevan dengan kebutuhan Anda. Tidak semua fitur ditujukan untuk semua orang.

| Persona | Cara Pakai | Fitur yang Digunakan |
| --- | --- | --- |
| **Pengguna Kasual** | Buka web app atau install PWA, tulis catatan, selesai. | Editor, E2EE judul dan isi catatan (passphrase), pin/label, dark mode, PWA offline |
| **Pengguna Mobile-First** | Kirim catatan cepat dari Telegram, proses nanti di web. | Semua fitur kasual + Telegram Bot, OCR gambar, inbox |
| **Power User / Knowledge Worker** | Sinkronkan catatan ke Obsidian untuk integrasi dengan vault PKM mereka. | Semua fitur di atas + Obsidian Sync plugin, API key management |
| **Content Writer / Marketer** | Tulis dan kelola publikasi fitur/artikel blog. | Blog & CMS Layer, WYSIWYG Editor, Trash System |
| **Team Manager** | Mengundang kolaborator untuk berbagi akses catatan dalam satu workspace. | Team Workspace Dashboard, E2E Note Sharing |
| **Social / Community User** | Diskusi dan berbagi wawasan di forum komunitas. | Semua fitur kasual + Forum Komunitas, Leaderboard, Achievements |

> **💡 Telegram, Obsidian, dan Forum adalah fitur opsional.** Anda bisa menggunakan Satset sepenuhnya hanya dari web app tanpa menyentuh ketiganya.

---

### 🎯 Fitur Utama

#### 🔐 **Keamanan & Privasi**

- **Enkripsi End-to-End (E2EE)** untuk judul dan isi catatan, AES-GCM 256-bit
- **Security Center** dashboard untuk memantau status keamanan akun
- **Report Security** page untuk pelaporan kerentanan
- Kunci catatan dibuka dengan passphrase enkripsi (PBKDF2-SHA256, 600.000 iterasi) yang terpisah dari password login, atau dengan kunci pemulihan
- Server hanya menyimpan kunci yang terbungkus, tidak pernah passphrase atau kunci itu sendiri. Label, status pin, dan waktu catatan tidak dienkripsi; batasan lain ada di [Keamanan & Enkripsi](#-keamanan--enkripsi)
- API Keys di-hash dengan SHA-256 sebelum disimpan, dengan token preview 4 karakter terakhir untuk identifikasi
- API Keys memiliki masa berlaku default 90 hari dan bisa di-revoke kapan saja dari web app
- Per-user scoping di D1 — pages function `functions/api/db.ts` menambahkan filter `WHERE user_id = ?` secara otomatis untuk setiap tabel private sebelum query mencapai database

#### 📱 **Integrasi Telegram** *(Opsional)*

- **Telegram Bot** untuk mengirim catatan, gambar, dan file langsung ke inbox
- **OCR otomatis** menggunakan Claude Haiku 5.5 (Anthropic) untuk ekstraksi teks dari gambar
- Dukungan berbagai format file: `.txt`, `.md`, `.csv`, `.json`, `.pdf`, `.docx`, `.xlsx`, `.pptx`
- Pairing mudah dengan kode verifikasi 6 karakter
- Notifikasi real-time untuk catatan baru di inbox

#### 🔄 **Sinkronisasi Obsidian** *(Opsional)*

- Plugin Obsidian untuk sinkronisasi otomatis catatan (didekripsi saat sync)
- Sinkronisasi satu arah (One-way sync): Satset → Obsidian
- API berbasis token untuk akses aman
- Backup otomatis untuk file yang mengalami konflik (Conflict Copy)
- Dukungan untuk label dan sistem tagging
- Ditujukan untuk pengguna yang sudah familiar dengan Obsidian dan konsep vault/plugin

#### ✍️ **Editor Catatan (Rich Text)**

- **Rich Text Editor (WYSIWYG)** dengan toolbars responsif
- **Markdown Support** dengan konversi otomatis HTML ↔ Markdown dan sanitization
- **Undo/Redo** functionality untuk plain text dan rich text mode
- **Pin notes** untuk akses cepat ke catatan penting
- **Label/tags** dengan warna untuk kategorisasi
- **Pencarian real-time** dengan client-side filtering untuk catatan terenkripsi
- **Search highlighting** — highlight matches di sidebar untuk scanning cepat
- **Search clear button** — tombol X untuk quick reset query
- **Keyboard shortcut** `Ctrl+K` / `Cmd+K` untuk focus ke search input
- **Export catatan** individu atau massal ke format `.txt`
- **Virtual scrolling** (`@tanstack/react-virtual`) untuk performa optimal dengan 1000+ catatan
- **Dark mode** dengan system preference detection
- **Full-screen mode** untuk fokus maksimal
- **Halaman Keyboard Shortcuts** — referensi lengkap semua shortcut tersedia di `/shortcuts`

#### 💬 **Community Forum** *(v2.7.0)*

- **Forum diskusi** lengkap dengan sistem kategori, threads, dan replies
- **Real-time updates** untuk thread dan reply baru
- **File/image attachments** — upload gambar dan file ke threads dan replies (maks 5MB, 3 file per post)
- **Drag & drop** support untuk upload attachments di desktop
- **Format didukung:** JPEG, PNG, GIF, WebP, TXT
- **Role-based access** — Admin badge untuk restricted categories, admin/mod-only thread creation
- **Thread editing** dengan inline form dan indikator "(diedit)"
- **Breadcrumb navigation** untuk navigasi mudah antar halaman forum
- **Forum service layer** untuk operasi data yang terstruktur
- Storage via **D1 BLOB rows** (`storage` table) untuk forum attachments

#### 📝 **Blog & CMS Layer** *(v2.11.0)*

- **Sistem CMS Terintegrasi** — Infrastruktur blog end-to-end tanpa party tools eksternal
- **WYSIWYG Rich Text Editor** — Menggunakan Tiptap lengkap dengan text formatting dan SEO metadata
- **Image Uploader** — Dukungan file upload untuk ilustrasi artikel
- **Trash & Retention System** — Lifecycle manajemen dengan soft delete, restore, dan permanent delete
- **Data Leakage Protection** — API security yang membatasi akses pada publikasi berstatus *Draft* dan *Trash*

#### 👥 **Team Workspace** *(v2.11.0)*

- **Admin Dashboard** — Antarmuka lengkap untuk manajemen anggota secara terpadu
- **Email Bypass System** — Mempermudah proses pengundangan kolaborator ke workspace
- **Role Management** — Mengatur perizinan masing-masing admin maupun member
- **Audit Logs** — Memantau rekaman aktivitas dan ketersediaan alokasi *seat* dalam sistem tim
- **Infinite Recursion Protected** — Keamanan PostgreSQL Row Level Security tersertifikasi dengan fungsi proteksi bypass loop

#### 🎙️ **Input Multi-Modal**

- Keyboard/typing tradisional
- Voice recording untuk catatan suara
- Drag-and-drop file upload (gambar, dokumen)
- Input dari Telegram (text, foto, file)
- Paste gambar langsung dari clipboard
- **Audio Memos** dengan transkripsi otomatis (Whisper large-v3-turbo di Cloudflare Workers AI)

#### 🔑 **Autentikasi Multi-Channel**

- **Google OAuth** untuk sign-in cepat
- **Email & Password** tradisional
- **Cookie-based Persistence** untuk sesi login jangka panjang
- **QR Code Session Transfer** untuk memindahkan login antar perangkat dengan aman
- **Magic Links** untuk login tanpa password
- **User Invitation** untuk mengundang pengguna baru via email
- Session management via custom JWT (`/api/auth/*` Pages Functions)

#### 🌐 **Progressive Web App (PWA) & Offline Support**

- **Installable** di desktop dan mobile sebagai standalone app
- **Service Worker** via `vite-plugin-pwa` + Workbox precaching (51+ assets)
- **Local-First Data Layer** — IndexedDB (Dexie.js) untuk offline CRUD, sync queue, dan data persistence
- **Background Sync & Conflict Resolution** — Last-Write-Wins (LWW) detection, sync-pull, sync-scheduler setiap 5 menit
- **Conflict logging** — `conflict_log` table untuk tracking dan resolusi konflik
- **Silent sync** — Sync engine berjalan di background tanpa gangguan visual
- **IndexedDB cleanup** otomatis saat logout untuk keamanan data
- Fast loading dengan precached app shell

#### 🏆 **Leaderboard & Gamifikasi**

- **Leaderboard** ranking penulis berdasarkan XP, catatan, karakter, dan streak
- **Podium Top 3** dengan visualisasi interaktif
- **Achievement badges** dengan kategori: Milestone, Streak, Special, Social
- **Rarity system** (Common, Rare, Epic, Legendary) untuk achievement
- **Weekly Challenges** — tantangan menulis mingguan dengan reward XP
- **XP & Leveling system** — dapatkan XP dari menulis, login harian, streak, dan challenge
- **Rank titles** progresif: Pencatat Pemula → Penulis Rajin → Pengarang Handal → Maestro Kata → Legenda Satset
- **Writing heatmap** — visualisasi aktivitas menulis 90 hari terakhir
- **Mini profile card** dengan avatar, level, rank, dan progress bar

#### 👋 **User Onboarding**

- **Onboarding Survey** interaktif 6 langkah untuk pengguna baru
- Kumpulkan data demografis (peran, tujuan, level pengalaman, sumber penemuan)
- UI card-based selection dengan dark mode support
- Progress indicator dengan animated pill dots
- Dialog konfirmasi skip untuk mencegah dismiss tidak sengaja
- Otomatis terpicu pada login pertama (Google OAuth & email)
- **Product Tour (Desktop)** — Guided tour interaktif 15 langkah yang memandu pengguna baru mengenal toolbar dan sidebar
- Tooltip positioning dinamis dengan space-maximizing algorithm yang menyesuaikan arah berdasarkan ruang viewport
- Fallback UI graceful jika elemen target tidak tersedia di DOM, dengan opsi skip manual
- **Restart Tour** — Menu item "Mulai Tur Panduan" (ikon Compass) di ProfileMenu untuk memulai ulang tour kapan saja

#### 📊 **Statistik & Personal Analytics**

- **Personal Analytics Page** — Halaman statistik note-taking personal dengan fitur export data
- Total catatan dan kata
- Grafik aktivitas pencatatan dan word count trends
- Label distribution analysis
- Streak tracking untuk konsistensi
- **System Status** page untuk memantau kesehatan layanan

#### 👤 **Profile & Avatar**

- **Toolbar Avatar** — Ikon profil circular dengan fallback chain: profiles table → Google `user_metadata` → initials
- **Avatar uploads** — Upload foto profil langsung dari halaman Profile
- **Real-time subscription** untuk live avatar updates di seluruh aplikasi
- **Profile Management** — Enhanced profile page dengan transfer history
- **Notification Bell** — Radix UI Popover untuk aksesibilitas mobile, viewport-safe positioning dengan `collisionPadding`

---

## 🚀 Teknologi Stack

### **Frontend**

- **React 18** - UI library
- **TypeScript** - Type safety (zero `any` types, strict ESLint)
- **Vite** - Build tool & dev server
- **shadcn/ui** - UI component library
- **Radix UI** - Accessible UI primitives (Popover, Dialog, dll.)
- **Tailwind CSS** - Styling framework
- **React Router** - Client-side routing (SPA via Cloudflare Pages Functions)
- **React Query** - Server state management
- **@tanstack/react-virtual** - Virtual scrolling untuk sidebar 1000+ catatan

### **Backend & Infrastructure**

- **Cloudflare Pages** - Hosting & CDN dengan catch-all Pages Function untuk SPA routing
- **Pages Functions** (`functions/api/`) - Server-side handlers di Workers runtime:
  - D1 gateway (`/api/db`) — mapping `from('table').select(...)` ke D1 prepared statements
  - Custom auth (`/api/auth/*`) — signup, login, OAuth, JWT issuance
  - Storage (`/api/storage/*`) — file upload/download dari BLOB rows di D1
  - Domain handlers (`/api/functions/*`) — Telegram, AI, Creem, sync, dll.
- **Cloudflare D1** (SQLite) - Database terikat di `wrangler.toml` (`DB` → `satset-notetaking-db`)
  - Skema didefinisikan di `migrations/` (SQLite, no PostgreSQL-only syntax)
  - Akses baris dan kolom dicek oleh gateway kebijakan di balik `/api/db` (`server/policy/`); tabel tanpa kebijakan ditolak
  - Migrasi lokal: `bun run db:migrate:local`. Jangan jalankan `db:migrate:remote` ke produksi (lihat `migrations/README.md`)

### **PWA & Offline**

- **vite-plugin-pwa** - PWA manifest & service worker generation
- **Workbox** - Precaching strategies & runtime caching
- **Dexie.js** - IndexedDB wrapper untuk local-first data layer
- **Background Sync** - Offline queue & conflict resolution (LWW)

### **Integrasi & API**

- **Telegram Bot API** - Messaging integration
- **Anthropic Claude API** (Claude Haiku 5.5, `claude-haiku-5-5`) - OCR gambar, judul, label, ringkasan, dan asisten menulis (`server/ai/claude.ts`, `server/ai/ocr.ts`)
- **Cloudflare Workers AI** (Whisper large-v3-turbo, `@cf/openai/whisper-large-v3-turbo`) - Transkripsi audio (`server/ai/whisper.ts`)
- **Web Crypto API** - Enkripsi browser-native (AES-GCM, PBKDF2)

> **Catatan Backend**: Runtime sepenuhnya di Cloudflare (Pages + Pages
> Functions + D1). Kode aplikasi memanggil `api` dari `src/api/client.ts`
> (`api.from('table').select(...)`, `api.auth.signInWithPassword(...)`, dll.),
> yang meneruskan request ke Pages Functions (`/api/db`, `/api/auth/*`,
> `/api/storage/*`, `/api/functions/*`). Tipe tabel dan respons ada di
> `src/api/types.ts`.

### **Testing & Quality**

- **Vitest** - Unit testing framework
- **Code Coverage** - Coverage tracking pada setiap test run
- **ESLint** - Strict typing rules (zero `any` types, zero errors)
- **Knip** - Dead code detection & removal

### **Libraries & Tools**

- **PDFJS** - PDF text extraction
- **Mammoth** - DOCX parsing
- **JSZip** - Office file parsing (XLSX, PPTX)
- **Lucide React** - Icon library
- **react-helmet-async** - SEO & meta tag management

---

## 📂 Struktur Proyek

```text
satset-notetaking/
├── src/
│   ├── components/          # Komponen UI reusable
│   │   ├── NoteEditor.tsx   # Editor catatan utama
│   │   ├── Sidebar.tsx      # Sidebar navigasi
│   │   ├── AudioRecorder.tsx
│   │   ├── ProfileMenu.tsx  # User profile navigation + restart tour
│   │   ├── OnboardingSurveyDialog.tsx  # Onboarding flow
│   │   ├── TelegramInboxBanner.tsx
│   │   ├── AttachmentUploader.tsx    # Forum file upload component
│   │   ├── AttachmentDisplay.tsx     # Forum attachment renderer
│   │   ├── note-editor/     # Komponen spesifik editor (toolbar, rich text)
│   │   ├── sidebar/         # Komponen spesifik sidebar (filters, list)
│   │   ├── tour/            # Product Tour components & tooltip positioning
│   │   └── ui/              # shadcn/ui base components
│   │
│   ├── pages/               # Halaman aplikasi
│   │   ├── Index.tsx        # Editor utama
│   │   ├── Home.tsx         # Landing page
│   │   ├── Auth.tsx         # Login/signup
│   │   ├── AuthConfirm.tsx  # Email confirmation callback
│   │   ├── Profile.tsx      # User profile, avatar, settings
│   │   ├── Community.tsx    # Leaderboard, achievements, challenges
│   │   ├── Integrations.tsx # Telegram integration setup
│   │   ├── ObsidianSync.tsx # Obsidian sync configuration
│   │   ├── Stats.tsx        # Personal analytics & statistik
│   │   ├── Status.tsx       # System status & health
│   │   ├── Security.tsx     # Security deep dive documentation
│   │   ├── ReportSecurity.tsx # Security vulnerability reporting
│   │   ├── Shortcuts.tsx    # Keyboard shortcuts reference
│   │   ├── Changelog.tsx    # Release history (auto-parsed dari CHANGELOG.md)
│   │   ├── Demo.tsx         # Demo/preview page
│   │   ├── About.tsx        # About Satset
│   │   ├── SatsetPrinciples.tsx # Prinsip & filosofi Satset
│   │   ├── BeginnerGuide.tsx # Panduan pemula
│   │   ├── HelpCenter.tsx   # Pusat bantuan (searchable)
│   │   ├── Privacy.tsx      # Kebijakan privasi (UU PDP compliant)
│   │   ├── Terms.tsx        # Syarat & ketentuan
│   │   ├── NotFound.tsx     # 404 page
│   │   └── forum/           # Community Forum pages
│   │       ├── ForumHome.tsx      # Forum homepage (kategori & latest)
│   │       ├── ForumCategory.tsx  # Category page (threads, sorting)
│   │       └── ForumThread.tsx    # Thread detail (replies, attachments)
│   │
│   ├── hooks/               # Custom React hooks
│   │   ├── useAuth.ts               # Authentication logic
│   │   ├── useCloudNotes.ts         # Notes CRUD + caching
│   │   ├── useApiKeys.ts            # API key management
│   │   ├── useEncryption.ts         # E2EE key management
│   │   ├── useOnboarding.ts         # Onboarding survey logic
│   │   ├── useTour.ts               # Product Tour state management
│   │   └── use-mobile.tsx           # Responsive utilities
│   │
│   ├── services/            # Service layers
│   │   └── forumService.ts  # Forum data operations (CRUD, queries)
│   │
│   ├── contexts/            # React Context providers
│   │   └── ...              # App-wide state management
│   │
│   ├── lib/                 # Utility functions & helpers
│   │   ├── encryption.ts    # AES-GCM E2EE implementation
│   │   ├── parseChangelog.ts # CHANGELOG.md parser (build-time)
│   │   ├── notesCache.ts    # Client-side caching
│   │   ├── aiContentUtils.ts
│   │   ├── labelGenerator.ts
│   │   └── validation.ts
│   │
│   ├── api/                 # Klien API ke Pages Functions
│   │   ├── client.ts        # `api`: query D1, auth, storage, functions
│   │   └── types.ts         # Tipe tabel dan respons
│
├── functions/               # Cloudflare Pages Functions
│   ├── [[path]].ts          # SPA catch-all
│   ├── _middleware.ts       # Request middleware
│   └── api/
│       ├── db.ts            # D1 gateway
│       ├── auth/            # signup / login / OAuth
│       ├── storage/         # file upload / download
│       └── functions/       # Telegram / AI / Creem / sync
│
├── migrations/              # D1 (SQLite) schema migrations
├── server/                  # Gateway kebijakan, auth, billing (dipakai Pages Functions)
│
├── .github/
│   └── copilot-instructions.md  # GitHub Copilot coding agent instructions
│
├── LICENSE              # GNU AGPL-3.0
├── NOTICE               # Atribusi pihak ketiga (Twemoji, workers-types)
├── TRADEMARKS.md        # Aturan pemakaian nama "Satset Notetaking"
├── CONTRIBUTING.md      # Cara menjalankan lokal dan berkontribusi
├── SECURITY.md          # Pelaporan kerentanan
├── CHANGELOG.md         # Riwayat perubahan semua versi (single source of truth)
├── release-notes/       # Release notes detail per versi
├── scripts/             # Automation scripts
│   └── generate-changelog.ts
├── public/              # Static assets
├── dist/                # Production build
└── ...                  # Config files (vite, tailwind, ts, vitest, dll)
```

---

## Run Locally

Ringkasan cara menjalankan Satset di mesin sendiri, tanpa akses ke akun Cloudflare layanan hosted. Versi lengkap, termasuk daftar secret opsional dan cek sebelum pull request, ada di [CONTRIBUTING.md](./CONTRIBUTING.md).

```bash
bun install
cp wrangler.example.toml wrangler.toml
cp .dev.vars.example .dev.vars   # isi JWT_SECRET
bun run db:migrate:local
bun run dev
```

Langkah rincinya:

### **Prerequisites**

- **Bun** >= 1.x ([install Bun](https://bun.sh))
- **Cloudflare Account** + `wrangler` (hanya untuk deploy; jalan lokal tidak butuh akun)
- **Telegram Bot Token** (opsional, untuk integrasi Telegram)
- **Anthropic API Key** (opsional, untuk OCR gambar dan fitur AI catatan; transkripsi audio memakai binding Workers AI `[ai]` di `wrangler.toml`)

### **1. Clone Repository**

```bash
git clone https://github.com/belajarcarabelajar/satset.git
cd satset
```

### **2. Install Dependencies**

```bash
bun install
```

### **3. Setup Environment Variables**

Buat file `.env` di root folder (jangan commit ke Git):

```env
# Cloudflare (untuk deploy & D1 migrations)
CLOUDFLARE_ACCOUNT_ID=your-cloudflare-account-id
CLOUDFLARE_API_TOKEN=your-cloudflare-api-token

# JWT secret (HMAC, untuk session tokens — set via wrangler pages secret put JWT_SECRET di prod)
JWT_SECRET=replace-with-a-long-random-string

# Telegram (untuk Pages Function webhook)
TELEGRAM_BOT_TOKEN=your_telegram_bot_token

# Claude API (untuk OCR gambar dan fitur AI catatan)
ANTHROPIC_API_KEY=your-anthropic-api-key
```

> Contoh lengkapnya ada di `.env.example`. File `.env` hanya untuk deploy dan
> skrip; secret runtime lokal ada di `.dev.vars` (lihat langkah 4).

### **4. Setup D1 Database**

1. Salin konfigurasi contoh. `wrangler.example.toml` memakai D1 id placeholder,
   cukup untuk D1 lokal:

   ```bash
   cp wrangler.example.toml wrangler.toml
   cp .dev.vars.example .dev.vars   # isi JWT_SECRET
   ```

2. Terapkan schema ke D1 lokal:

   ```bash
    # Local (miniflare, dipakai `vite dev`)
    bun run db:migrate:local
   ```

   Skema D1 didefinisikan di `migrations/` (SQLite). File pertama
   (`0001_prod_baseline.sql`) adalah salinan skema produksi, 40 tabel.
   Kalau `.wrangler/state` dibuat dari migrasi lama, hapus dulu folder itu.
   Jangan jalankan `bun run db:migrate:remote` ke produksi: tabelnya sudah ada
   di sana dan produksi tidak memakai `d1_migrations`. Rinciannya ada di
   `migrations/README.md`.

   Pages Functions butuh `JWT_SECRET` di `.dev.vars`; tidak ada secret cadangan.
   Key lain di `.dev.vars.example` opsional (AI, Telegram, Creem, email).

3. (Produksi, opsional) Secret Pages diset lewat:

   ```bash
   wrangler pages secret put CREEM_API_KEY
   wrangler pages secret put TELEGRAM_BOT_TOKEN
   ```

### **5. Run Development Server**

```bash
bun run dev
```

Vite berjalan di `http://localhost:8080` (UI dengan hot reload). API `/api/*` dilayani Pages Functions; untuk menjalankan UI dan API bersama dengan D1 lokal:

```bash
bun run build
bun x wrangler pages dev apps/web/dist
```

### **6. Build untuk Production**

```bash
bun run build
```

Output akan tersimpan di folder `apps/web/dist/`, lalu di-deploy ke Cloudflare Pages.

---

## 🧪 Development & Testing

### **Running Tests**

```bash
# Run all tests
bun run test

# Run tests with coverage report
bun run test -- --coverage

# Run linter
bun run lint
```

### **Code Quality Standards**

- **Zero `any` types** — ESLint strict typing enforced across entire codebase
- **Zero ESLint errors** — Clean linting pada setiap commit
- **Code coverage tracking** — Vitest coverage reports pada setiap test run
- **Dead code removal** — Knip audit untuk deteksi unused exports dan dependencies

### **AI-Assisted Development**

- **GitHub Copilot Coding Agent**: configured via `.github/copilot-instructions.md`
- **Copilot setup steps** — `copilot-setup-steps.yml` untuk environment bootstrap otomatis

---

## 🔐 Keamanan & Enkripsi

### **End-to-End Encryption (E2EE)**

Judul dan isi catatan Anda dienkripsi di perangkat Anda dengan kunci yang diturunkan dari passphrase enkripsi, terpisah dari password login. Server kami hanya menyimpan kunci yang terbungkus, tidak pernah passphrase atau kunci itu sendiri. Draf dan antrean sinkronisasi offline di perangkat Anda juga dienkripsi. Skemanya:

1. **Kunci data (DEK)** → Setiap pengguna punya satu kunci AES-GCM 256-bit acak yang dibuat di perangkat dan dipakai untuk mengenkripsi judul dan isi catatan
2. **Passphrase enkripsi** → Pengguna membuat passphrase enkripsi (minimal 12 karakter) yang terpisah dari password login. Kunci pembungkus diturunkan darinya dengan PBKDF2-SHA256 (600.000 iterasi)
3. **Kunci pemulihan** → Kunci pemulihan acak menjadi jalur kedua untuk membuka DEK (kunci pembungkus diturunkan dengan HKDF)
4. **Storage** → Server hanya menyimpan ciphertext dan DEK yang terbungkus, tidak pernah passphrase atau DEK itu sendiri
5. **Decryption** → Catatan didekripsi di perangkat setelah pengguna membuka kunci dengan passphrase enkripsi atau kunci pemulihan. Mengganti passphrase hanya membungkus ulang DEK, catatan tidak dienkripsi ulang

**Format Enkripsi:**

```text
v3|<key-id>|<base64-iv>|<base64-ciphertext>
```

Catatan lama berformat v1 dan v2 dimigrasikan ke v3 di perangkat pengguna.

> **Batasan:** Yang tidak dienkripsi: label, status pin, dan waktu (timestamp) catatan. Saat Anda memakai fitur AI, isi catatan tersebut dikirim ke penyedia AI. Persetujuan Anda diminta sekali di setiap perangkat, dan diminta lagi setelah logout. Pesan Telegram melewati server kami sebelum diimpor ke catatan Anda. Enkripsi baru berlaku setelah pesan itu masuk ke catatan. Catatan milik pengguna yang belum login sejak pembaruan ini tetap memakai skema enkripsi lama sampai login berikutnya. Jika passphrase enkripsi dan kunci pemulihan sama-sama hilang, catatan Anda tidak dapat dipulihkan. Rincian lengkap ada di halaman [Syarat & Ketentuan](https://satset.belajarcarabelajar.com/terms) bagian 5 (Enkripsi Sisi Klien & Risiko Kehilangan Data).

> ⚠️ **Catatan untuk pengguna Obsidian Sync:** Sinkronisasi ke Obsidian memerlukan dekripsi catatan di sisi klien. File yang tersimpan di vault Obsidian Anda adalah **plaintext** dan tidak dilindungi oleh enkripsi E2E Satset. Pastikan perangkat Anda menggunakan enkripsi disk (full-disk encryption) untuk proteksi tambahan.

### **API Key Security**

- API keys di-hash menggunakan **SHA-256** (via Web Crypto API) sebelum disimpan ke database. Plaintext token tidak pernah tersimpan di server setelah generation.
- Setiap key memiliki **masa berlaku 90 hari** secara default. Key yang kedaluwarsa otomatis ditolak oleh Pages Functions.
- User dapat **me-revoke** key kapan saja dari halaman Integrations.
- Token preview (4 karakter terakhir) disimpan untuk memudahkan identifikasi key tanpa mengekspos token penuh.

### **Gateway Kebijakan**

Setiap request database lewat `/api/db` diperiksa terhadap kebijakan per tabel (`server/policy/`) sebelum SQL dibangun; tabel tanpa kebijakan ditolak:

- User hanya bisa mengakses data milik mereka sendiri
- API keys di-hash sebelum disimpan
- Telegram integrations terisolasi per user
- Forum threads dan replies dilindungi per user untuk operasi write
- Restricted forum categories tetap readable oleh semua user, dengan write protection di gateway

---

## 📱 Cara Menggunakan Integrasi Telegram

### **Setup Bot**

1. Buka aplikasi web Satset → **Integrations**
2. Klik **"Generate Pairing Code"** → Salin kode 6 karakter
3. Buka chat dengan bot Telegram: `@YourBotUsername`
4. Kirim command: `/start KODE-ANDA`
5. Bot akan konfirmasi koneksi berhasil ✅

### **Mengirim Catatan**

- **Text:** Kirim pesan biasa → Tersimpan di Satset Inbox
- **Gambar:** Kirim foto → OCR otomatis ekstrak teks
- **File:** Kirim `.txt`, `.md`, `.docx`, `.pdf`, dll. → Konten ter-import

### **Commands Bot**

- `/start KODE` — Hubungkan akun Satset
- `/status` — Cek jumlah catatan di inbox
- `/logout` — Putuskan koneksi akun
- `/help` — Tampilkan bantuan

### **Proses Inbox**

1. Catatan masuk ke **Telegram Inbox** (belum terenkripsi)
2. Buka aplikasi web → Banner notifikasi muncul
3. Klik **"Process All"** → Catatan dienkripsi dan masuk ke vault Anda

---

### **Sinkronisasi Obsidian**

### **Setup Plugin**

1. Di aplikasi web Satset → **Obsidian Sync**
2. Generate API Key → Salin token
3. Install plugin Satset ke Obsidian vault Anda
4. Paste API key di settings plugin
5. Aktifkan auto-sync

### **Cara Kerja Sync**

- **One-way sync:** Catatan dari Satset dikirim ke Obsidian (Satset → Obsidian).
- **Conflict Backup:** Jika Anda mengedit catatan di Obsidian dan ada update dari server, catatan lokal Anda akan **di-rename** sebagai backup (Conflict Copy) agar data tidak hilang.
- **Format:** Catatan disimpan sebagai file `.md` di folder yang ditentukan.
- **Enkripsi:**
  - **File `.md` di vault Obsidian tersimpan sebagai teks polos.** Gunakan enkripsi disk (BitLocker, FileVault, LUKS) jika Anda membutuhkan proteksi di perangkat lokal.
  - **Plugin belum mendukung enkripsi passphrase.** Plugin masih membuka catatan dengan kunci skema lama (diturunkan dari data akun), jadi catatan yang sudah dipindah ke enkripsi passphrase tidak bisa dibuka olehnya.
  - Plugin juga masih memanggil server sync lama (`api.belajarcarabelajar.com/functions/v1/sync-notes`), yang saat ini tidak aktif.

---

## Agen AI (MCP dan CLI)

Agen AI seperti Claude Code, Codex, OpenCode, Cursor, Antigravity, Gemini CLI, dan VS Code Copilot bisa menyimpan catatan ke **inbox agen** (paket Pro atau Team). Catatan disegel di mesin agen ke kunci publik inbox Anda, jadi server hanya menyimpan data terenkripsi. Catatan menunggu di inbox agen; buka lonceng notifikasi di web app lalu impor dari bagian **Inbox agen**. Agen hanya bisa menulis: agen tidak bisa membaca atau mencari catatan.

1. Di web app buka **Integrations** → kartu **Agen AI** → **Hubungkan agen**, lalu salin string pairing (rahasia, tampil sekali).
2. Di mesin agen (butuh [Bun](https://bun.sh)): `bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-cli-0.1.0.tgz satset pair -`, tempel string pairing (agar API key tidak tersimpan di riwayat shell), lalu cocokkan sidik jari yang dicetak dengan yang tampil di web app.
3. Pasang MCP server: `bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-cli-0.1.0.tgz satset init <harness>` (scope user; `--project` untuk file proyek).

| Harness | `init` |
|---|---|
| Claude Code | `claude-code` |
| Codex CLI | `codex` |
| OpenCode | `opencode` |
| Cursor | `cursor` |
| Antigravity | `antigravity` |
| Gemini CLI | `gemini` |
| VS Code Copilot | `vscode` |

Skill untuk Claude Code: salin atau symlink `skills/satset` ke `~/.claude/skills/satset`, misalnya `cp -r skills/satset ~/.claude/skills/satset`.

`satset-cli` dan `satset-mcp` tidak ada di npm: tiap versi berupa tarball di GitHub Release `agent-v<versi>` dan dijalankan dengan Bun. Jangan jalankan nama `satset` saja lewat bunx atau npx: nama npm itu milik paket lain. Format amplop, kontrak endpoint, kode error, dan batasnya ada di [docs/AGENT_API.md](./docs/AGENT_API.md).

---

## 💬 Community Forum

Forum komunitas Satset memungkinkan pengguna berdiskusi, berbagi tips, dan berkolaborasi.

### **Fitur Forum**

- **Kategori** — Forum terorganisir berdasarkan topik (beberapa restricted untuk admin/mod)
- **Threads & Replies** — Buat thread baru dan balas diskusi
- **Attachments** — Upload gambar dan file langsung ke thread/reply (maks 5MB, 3 file per post)
- **Thread Editing** — Edit thread sendiri dengan indikator "(diedit)"
- **Admin Tools** — Admin badge, restricted category access, moderasi

### **Format File Didukung**

- 🖼️ Gambar: JPEG, PNG, GIF, WebP
- 📄 Dokumen: TXT

### **Akses Forum**

- Semua user bisa **membaca** semua kategori termasuk restricted
- Hanya admin/mod yang bisa **membuat thread** di restricted categories
- Semua user bisa membuat thread dan reply di kategori publik

---

## Nama dan Logo

Nama "Satset Notetaking" dicadangkan untuk layanan hosted di satset.belajarcarabelajar.com; fork perlu memakai nama lain. Logo dan ikon memakai emoji memo Twemoji (CC-BY 4.0) dan tidak diklaim. Rinciannya ada di [TRADEMARKS.md](./TRADEMARKS.md) dan [NOTICE](./NOTICE).

---

## 📚 Dokumentasi Tambahan

- **[CHANGELOG.md](./CHANGELOG.md)** — Riwayat perubahan semua versi (single source of truth, auto-parsed oleh Changelog page)
- **[release-notes/](./release-notes/)** — Release notes detail per versi
- **[CONTRIBUTING.md](./CONTRIBUTING.md)**: menjalankan lokal, cek pull request, lisensi kontribusi
- **[SECURITY.md](./SECURITY.md)**: kebijakan keamanan dan pelaporan kerentanan
- **[SECURITY_OVERVIEW.md](./docs/SECURITY_OVERVIEW.md)** — Detail implementasi keamanan
- **[AGENT_API.md](./docs/AGENT_API.md)**: API agen AI (pairing, amplop tersegel, endpoint, harness)
- **[migrations/README.md](./migrations/README.md)**: migrasi D1
- **[satset-obsidian-sync](https://github.com/belajarcarabelajar/satset-obsidian-sync)**: plugin Obsidian (repo terpisah, MIT)

---

## 🤝 Kontribusi

Kontribusi sangat diterima! Baca [CONTRIBUTING.md](./CONTRIBUTING.md) untuk cara menjalankan lokal, cek yang dijalankan CI, dan lisensi kontribusi (inbound=outbound, tanpa CLA dan tanpa DCO sign-off). Semua peserta mengikuti [Code of Conduct](./CODE_OF_CONDUCT.md).

Silakan buat issue atau pull request untuk:

- Bug fixes
- Feature requests
- Documentation improvements
- Translation (i18n)

### **Development Workflow**

1. Fork repository
2. Buat feature branch: `git checkout -b feature/amazing-feature`
3. Jalankan cek di [CONTRIBUTING.md](./CONTRIBUTING.md#pull-request-checks) yang tersentuh perubahan Anda
4. Commit changes: `git commit -m 'Add amazing feature'`
5. Push ke branch: `git push origin feature/amazing-feature`
6. Buat Pull Request

---

## 📄 License

Kode di repositori ini berlisensi **GNU Affero General Public License v3.0 only** (AGPL-3.0-only). Lihat [LICENSE](./LICENSE). Bila Anda menjalankan versi yang dimodifikasi sebagai layanan jaringan, AGPL mewajibkan kode sumbernya tersedia bagi pengguna layanan itu.

Paket klien berlisensi **MIT**: [plugin Obsidian](https://github.com/belajarcarabelajar/satset-obsidian-sync) di repositorinya sendiri, serta CLI (`packages/cli`) dan MCP server (`packages/mcp`) di repositori ini, masing-masing dengan berkas LICENSE sendiri.

Atribusi pihak ketiga ada di [NOTICE](./NOTICE). Nama "Satset Notetaking" tidak termasuk lisensi kode; lihat [TRADEMARKS.md](./TRADEMARKS.md).

---

## Security

Jangan laporkan kerentanan lewat issue publik. Pakai [GitHub private vulnerability reporting](https://github.com/belajarcarabelajar/satset/security/advisories/new); jalur lain dan cakupannya ada di [SECURITY.md](./SECURITY.md).

---

## 🔗 Links & Resources

- **Live App:** [https://satset.belajarcarabelajar.com](https://satset.belajarcarabelajar.com)
- **Changelog:** [CHANGELOG.md](./CHANGELOG.md)
- **Deployment:** [Cloudflare Pages](https://pages.cloudflare.com/)
- **Documentation:** See `/docs` folder
- **Issues:** [GitHub Issues](https://github.com/belajarcarabelajar/satset/issues)

---

## 💡 Tips & Best Practices

### **Untuk Pengguna**

1. **Simpan Passphrase dan Kunci Pemulihan:** Catat passphrase enkripsi dan simpan kunci pemulihan di tempat aman. Jika keduanya sama-sama hilang, catatan Anda tidak dapat dipulihkan
2. **Regular Export:** Export catatan secara berkala sebagai backup
3. **Offline Mode:** Satset bekerja offline — catatan akan disinkronkan otomatis saat koneksi kembali
4. **Keyboard Shortcuts:** Gunakan `Ctrl+K` untuk quick search, lihat semua shortcut di halaman `/shortcuts`
5. **Forum Etiquette:** Gunakan forum untuk diskusi konstruktif, attach file yang relevan (maks 5MB per file)
6. **Telegram Rate Limits:** Jangan spam bot dengan terlalu banyak request sekaligus
7. **Obsidian Sync:** Hindari edit catatan yang sama secara bersamaan di web dan Obsidian
8. **API Key Security:** API key untuk Obsidian Sync tersimpan di file `data.json` di vault Anda (plaintext). Jangan share folder vault ke layanan cloud yang tidak terenkripsi. Revoke key segera jika perangkat hilang atau compromised. Key berlaku 90 hari — regenerate dari halaman Integrations sebelum kedaluwarsa.

### **Untuk Developer**

1. **Import Alias:** Gunakan `@/` alias untuk import path yang lebih rapi

   ```typescript
   import { Button } from '@/components/ui/button';
   import { useCloudNotes } from '@/hooks/useCloudNotes';
   ```

2. **Type Safety:** Semua komponen sudah full TypeScript dengan zero `any` types
3. **Testing:** Jalankan `bun run test` sebelum commit, periksa coverage report
4. **D1 Local Dev:** `wrangler dev` menjalankan Pages Functions + D1
   secara lokal. Untuk eksplorasi data cepat, gunakan
   `bun x wrangler d1 execute satset-notetaking-db --local --command "..."`.
5. **Changelog Updates:** Edit `CHANGELOG.md` saja — halaman Changelog UI otomatis ter-update (parsed at build-time)
6. **Forum Service Layer:** Gunakan `forumService.ts` untuk semua operasi data forum, jangan query langsung

---

## 🙏 Acknowledgments

Dibangun dengan:

- [Cloudflare Pages](https://pages.cloudflare.com) - Hosting & global CDN
- [Cloudflare D1](https://developers.cloudflare.com/d1) - Managed SQLite at the edge
- [shadcn/ui](https://ui.shadcn.com) - Beautifully designed components
- [Radix UI](https://www.radix-ui.com) - Accessible UI primitives
- [Anthropic Claude](https://www.anthropic.com) - OCR gambar dan fitur AI catatan
- [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) - Transkripsi audio dengan Whisper
- [Obsidian](https://obsidian.md) - Knowledge base platform
- [Dexie.js](https://dexie.org) - IndexedDB wrapper for offline support
- [Workbox](https://developer.chrome.com/docs/workbox/) - Service worker tooling
- [@tanstack/react-virtual](https://tanstack.com/virtual) - Virtual scrolling

---

### **Made with ❤️ by Satset Team**
