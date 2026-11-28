# Acuan Audit Fitur dan Komponen - Satset Notetaking

Dokumen ini berisi daftar lengkap seluruh fitur, halaman, komponen, *custom hooks*, utilitas global, dan fungsi backend (*Edge Functions*) pada aplikasi **Satset Notetaking** sebagai referensi utama dalam pelaksanaan audit fungsional, keamanan, kinerja, maupun struktural.

---

## 1. Fitur Utama & Modul (Core Features)

### 1.1. Client-Side End-to-End Encryption (Keamanan Kritikal)
*   **Mekanisme**: Enkripsi AES-GCM 256-bit dengan derivasi kunci PBKDF2 langsung di peramban klien.
*   **Prinsip Keamanan**: Data catatan mentah (*plaintext*) didekripsi secara lokal di memori dan tidak pernah dikirim ke server Supabase dalam bentuk tidak terenkripsi.
*   **Tautan Terbagi**: Fitur *Shared Note Crypto* untuk enkripsi/dekripsi tautan berbagi catatan secara aman di publik menggunakan URL token terenkripsi.

### 1.2. Offline-First & PWA Sync (Sync Manager)
*   **PWA**: Aplikasi dapat diinstal langsung ke perangkat klien melalui *Service Worker* (`vite-plugin-pwa`).
*   **Penyimpanan Lokal**: Menggunakan database IndexedDB lokal via library `Dexie.js`.
*   **Sinkronisasi Latar Belakang**: `syncManager` memantau jaringan secara real-time, mengantrekan mutasi lokal di `pwaNotesQueue`, dan menggunakan `conflictResolver` (algoritma *Last-Write-Wins* terenkripsi) untuk menangani konflik data dengan server.

### 1.3. Integrasi Bot Telegram
*   **Tujuan**: Memungkinkan pencatatan cepat via Telegram ke kotak masuk (*inbox*) pengguna.
*   **OCR Gambar**: Ekstraksi teks dari kiriman foto lewat fungsi `process-image`, dibaca oleh Claude Haiku 5.5 (Anthropic) setelah persetujuan foto per perangkat (`server/ai/ocr.ts`).
*   **Transkripsi Suara**: Mengonversi berkas audio suara (.ogg/voice) menjadi teks secara otomatis menggunakan Edge Function `transcribe-audio`.

### 1.4. Sinkronisasi Obsidian
*   **Bidirectional Sync**: Sinkronisasi dua arah catatan Satset dengan vault Obsidian eksternal pengguna menggunakan Git submodule `satset-obsidian-sync` dan Edge Function `sync-notes`.

### 1.5. Bantuan Penulisan Berbasis AI
*   **Layanan AI**: Claude Haiku 5.5 (Anthropic) melalui fungsi `generate-ai-content` (`functions/api/functions/[[path]].ts`, `server/ai/claude.ts`).
*   **Fitur**: 
    *   Pembuat judul otomatis (`TitleGeneratorButton`).
    *   Pembuat tag/label otomatis (`LabelGeneratorButton`).
    *   Penyunting teks otomatis (perbaikan tata bahasa, perluasan paragraf, dsb.).

### 1.6. Audio Recorder & Player
*   **Fungsi**: Rekam suara langsung dalam dasbor via Web Audio API (`AudioRecorder`) atau widget melayang (`FloatingAudioButton`). Dukungan pemutaran berkas audio langsung dalam editor catatan.

### 1.7. Langganan & Sistem Billing (Creem Integration)
*   **Gateway**: Terintegrasi penuh dengan Creem Payment Processor.
*   **Tier Layanan**: Paket Free, Pro, dan Team.
*   **Pembatasan**: Pembatasan fitur secara dinamis menggunakan wrapper component `FeatureGate`.

### 1.8. Kolaborasi & Ruang Kerja Tim (Teams)
*   **Kolaborasi**: Ruang kerja tim kolaboratif dengan RLS (Row Level Security) ketat, fitur manajemen anggota, pengundangan pengguna (`invite-user`), dan pengelolaan metode pembayaran tim.

### 1.9. Forum Komunitas Terproteksi
*   **Akses**: Khusus untuk pengguna terdaftar.
*   **Fitur**: Pembuatan utas, kategori dinamis, pencarian utas, komentar, serta unggahan berkas lampiran dengan validasi tipe berkas.

### 1.10. CMS & Blog Publik
*   **Akses Publik**: Blog ramah SEO untuk pemasaran organik.
*   **CMS Admin**: Dasbor administrasi untuk staf pengembang (`BlogAdminDashboard`), editor WYSIWYG artikel (`BlogEditor`), pengelolaan kategori, tag, gambar sampul, serta pembuangan sementara (*trash*).

---

## 2. Struktur Halaman & Rute Aplikasi (`src/pages/`)

Aplikasi dikonfigurasi menggunakan React Router DOM v6 dengan *code-splitting* (`React.lazy`) guna mereduksi beban pemuatan bundel awal (*initial bundle size*).

### 2.1. Halaman Publik & Pemasaran
*   `/` — **Home**: Halaman landas utama (*landing page*) berkinerja tinggi (eagerly loaded).
*   `/about` — **About**: Halaman tentang filosofi dan visi Satset.
*   `/satset-principles` — **SatsetPrinciples**: Dokumen komitmen privasi dan keamanan enkripsi.
*   `/beginner-guide` — **BeginnerGuide**: Laman edukasi panduan pengguna baru.
*   `/privacy` & `/terms` — **Privacy & Terms**: Kebijakan hukum dan ketentuan penggunaan layanan.
*   `/security` & `/report-security` — **Security Hub**: Informasi audit keamanan, detail enkripsi, dan form pelaporan bug keamanan (vulnerability disclosure).
*   `/help` — **Help Center**: Pusat bantuan interaktif dengan modul pencarian FAQ.
*   `/changelog` — **Changelog**: Daftar riwayat rilis pembaruan produk.
*   `/status` — **Status**: Dasbor status kesehatan sistem secara real-time.
*   `/pricing` — **Pricing**: Skema paket berlangganan Pro dan Team.
*   `/demo` — **Demo**: Arena coba instan tanpa daftar akun.
*   `/s/:token` — **SharedNoteView**: Penampil catatan terenkripsi melalui tautan berbagi.

### 2.2. Halaman Autentikasi
*   `/auth` — **Auth**: Formulir masuk (*Sign-in*) dan daftar (*Sign-up*) dengan Magic Link / OTP.
*   `/auth/confirm` — **AuthConfirm**: Halaman verifikasi email sukses.

### 2.3. Dasbor Aplikasi Terproteksi (`/app/*`)
*   `/app` — **Index (Main App)**: Ruang kerja utama berisi editor teks kaya (`NoteEditor`) dan panel catatan samping (`Sidebar`).
*   `/app/profile` — **Profile**: Panel kelola akun, reset master key, ekspor kunci enkripsi, dan ganti sandi.
*   `/app/notifications` — **Notifications**: Riwayat notifikasi sistem dan tim.
*   `/app/leaderboard` — **Community Leaderboard**: Papan peringkat keaktifan komunitas.
*   `/app/integrations` — **Integrations**: Panel aktivasi API developer, webhook Telegram, dan Obsidian.
*   `/app/obsidian-sync` — **ObsidianSync**: Panel kelola otentikasi repositori Obsidian Git.
*   `/app/stats` — **Stats**: Panel visualisasi data statistik catatan berbasis Recharts.
*   `/app/shortcuts` — **Shortcuts**: Panduan pintasan tombol keyboard.
*   `/app/billing` — **Billing**: Laman manajemen tagihan aktif, invoice, dan riwayat pembayaran Creem.
*   `/app/usage` — **Usage**: Tampilan detail konsumsi kuota bulanan AI, OCR, dan transkripsi.
*   `/app/team` — **TeamDashboard**: Dasbor kelola tim kolaboratif.

### 2.4. Rute Halaman Forum Komunitas (`/app/community/*`)
*   `/app/community` / `/app/community/forum` — **ForumHome**: Laman beranda komunitas forum.
*   `/app/community/forum/new` — **ForumNewThread**: Pembuatan utas baru.
*   `/app/community/forum/c/:categorySlug` — **ForumCategory**: Daftar utas dalam kategori tertentu.
*   `/app/community/forum/t/:threadId` — **ForumThread**: Konten detail utas beserta respons komentar.
*   `/app/community/forum/search` — **ForumSearchResults**: Penampil hasil filter pencarian forum.

### 2.5. Rute Halaman Admin (`/app/admin/*`)
*   `/app/admin/billing` — **AdminBilling**: Laman kelola transaksi, kupon diskon, lisensi hadiah (*gifts*), dan langganan pengguna global dari Creem.
*   `/app/admin/blog` — **BlogAdminDashboard**: Manajemen artikel blog internal.
*   `/app/admin/blog/new` / `/app/admin/blog/edit/:id` — **BlogEditor**: Halaman editor WYSIWYG untuk menyunting artikel blog internal.
*   `/app/admin/blog/trash` — **BlogTrash**: Folder artikel terhapus yang dapat dipulihkan kembali.

---

## 3. Komponen Antarmuka (`src/components/`)

### 3.1. Komponen Editor Catatan (`src/components/note-editor/`)
*   `RichTextEditor.tsx` & `RichTextToolbar.tsx`: Editor berbasis TipTap dengan kustomisasi gaya Vanilla CSS dan format teks kompleks.
*   `DropZone.tsx`: Penangan drop-file dokumen (PDF, DOCX) dan gambar langsung ke dalam kanvas editor.
*   `ImportButton.tsx`: Pengimpor berkas dokumen lokal dengan konversi instan ke teks editor.
*   `LabelManager.tsx`: Dialog kelola tagar/label warna pada catatan aktif.
*   `ShareNoteDialog.tsx`: Dialog pembuatan kunci enkripsi unik tautan berbagi publik.
*   `MobileToolbarDropdown.tsx` & `TabletToolbarDropdown.tsx`: Responsivitas bilah kontrol editor untuk perangkat layar kecil.

### 3.2. Komponen Sidebar (`src/components/sidebar/`)
*   `SidebarHeader.tsx`: Pengelola bar pencarian catatan, tombol buat catatan baru, dan menu aksi massal.
*   `SidebarNoteList.tsx` & `SidebarNoteItem.tsx`: Virtual list (TanStack Virtual) penampil kartu catatan untuk performa rendering tinggi.
*   `SidebarFilters.tsx` & `SidebarSortControls.tsx`: Fungsionalitas menyaring catatan (berdasarkan label/favorit) dan urutan (terakhir diubah, alfabetis).

### 3.3. Komponen Tagihan & Langganan (`src/components/pricing/`)
*   `PricingCard.tsx`: Komponen kartu visual berisi deskripsi fitur dan harga paket.
*   `ComparisonTable.tsx` & `CompetitorComparison.tsx`: Komparasi mendalam fitur Satset vs alternatif lain.
*   `SubscriptionManager.tsx`: Integrasi portal billing eksternal Creem bagi pengguna aktif.

### 3.4. Komponen Integrasi (`src/components/integrations/`)
*   `ApiKeysManager.tsx`: Dasbor manajemen API Key pengembang.
*   `TelegramIntegrationCard.tsx`: Dasbor setup webhook Telegram Bot, tautan akun, dan kustomisasi bot.
*   `ObsidianSyncCard.tsx`: Ringkasan ringkas status integrasi Obsidian vault.

### 3.5. Komponen Komunitas Forum (`src/components/forum/`)
*   `ForumSearch.tsx` & `ForumNav.tsx`: Bilah navigasi dan formulir pencarian komunitas.
*   `ThreadCard.tsx`: Kartu ringkasan utas forum.
*   `ReplyEditor.tsx` & `ReplyItem.tsx`: Editor balasan komentar dengan integrasi lampiran.
*   `AttachmentUploader.tsx` & `AttachmentDisplay.tsx`: Pengelola unggahan berkas lampiran forum.

### 3.6. Komponen CMS Blog (`src/components/blog/` & `src/components/admin/blog/`)
*   `BlogWysiwygEditor.tsx`: Editor kaya fitur untuk penulisan artikel oleh staf/admin.
*   `BlogCategoriesTab.tsx` & `BlogFeaturedImage.tsx`: Kelola metadata dan sampul artikel.
*   `BlogSEO.tsx`: Penyuntik data meta dinamis (`react-helmet-async`) pada tiap laman blog.

### 3.7. Komponen Pemandu (`src/components/tour/` & `src/components/guide/`)
*   `ProductTour.tsx`: Fitur *interactive tour guide* (berbasis React Joyride) saat login awal.
*   `FAQ.tsx`, `KeyboardShortcuts.tsx`, `QuickStartGuide.tsx`: Widget panduan bantuan pengguna.

---

## 4. Custom React Hooks (`src/hooks/`)

*   `useEncryption.ts`: Manajemen daur hidup kunci enkripsi klien, pemuatan *master key*, enkripsi, dan dekripsi teks.
*   `useOfflineSync.ts`: Handler pendaftaran siklus sinkronisasi latar belakang PWA.
*   `useNotesFetcher.ts` & `useNotesMutator.ts`: Pemisah *query operations* dan *mutation operations* (TanStack React Query) dengan integrasi cache offline.
*   `useSupabaseAuth.ts`: Autentikasi sesi Supabase, profil, pengelolaan peran, dan penanganan status kedaluwarsa token.
*   `useTelegramInbox.ts` & `useTelegramIntegration.ts`: Mengelola data masuk dari Telegram bot dan pengaturan integrasi akun.
*   `useTeam.ts`: Manajemen keanggotaan tim, RLS (Row Level Security), dan pembagian peran anggota tim.
*   `useSubscription.ts`: Hubungan ke data billing, verifikasi tier akses aktif secara dinamis.
*   `useActiveNote.ts`: Manajemen *state* catatan yang sedang aktif disunting di editor.
*   `useBfcacheRestore.ts`: Memulihkan konektivitas sesi dan membersihkan cache usang saat peramban kembali via tombol Back/Forward (*Back/Forward Cache*).
*   `useNotifications.ts`: Pengelolaan notifikasi pengguna (baca, hapus, langganan real-time).

---

## 5. Pustaka & Utilitas Global (`src/lib/`)

*   `encryption.ts`: Primitif kriptografi inti (AES-GCM encrypt/decrypt, PBKDF2 key derivation, *import/export* kunci).
*   `syncManager.ts`: Mesin sinkronisasi utama yang beroperasi di latar belakang.
*   `conflictResolver.ts`: Algoritma resolusi konflik versi data (Last-Write-Wins terenkripsi).
*   `db.ts`: Inisialisasi basis data IndexedDB (Dexie) beserta skema tabel lokal (`notes`, `mutations_queue`, dsb).
*   `fileImport.ts`: Utilitas ekstraksi dan parsing dokumen PDF (`pdfjs-dist`) dan DOCX (`mammoth`).
*   `sanitize.ts`: Sanitizer HTML berbasis `DOMPurify` untuk menghindari celah keamanan XSS pada editor catatan dan artikel forum.
*   `validation.ts`: Schema validator berbasis Zod untuk input catatan, profil, dan data formulir.
*   `appVersion.ts`: Deteksi versi sistem untuk penanganan migrasi skema database lokal dan paksa pembaruan aplikasi.

---

## 6. Fungsi Edge Backend (`supabase/functions/`)

*   `telegram-webhook`: Menerima update pesan masuk dari bot Telegram.
*   `process-image`: Ekstraksi tulisan (OCR) dari foto yang dipilih di editor, lewat Claude Haiku 5.5 (Anthropic). Handler foto Telegram belum ada.
*   `transcribe-audio`: Mengubah rekaman suara Telegram (audio berkas) menjadi teks transkripsi menggunakan API AI.
*   `sync-notes`: Sinkronisasi eksternal API dengan plugin Obsidian.
*   `generate-ai-content`: Berkomunikasi dengan Claude Haiku 5.5 (Anthropic) untuk generasi teks editor.
*   `creem-checkout`, `creem-webhook`, `creem-manage`, `creem-admin`: Seluruh fungsionalitas manajemen pembayaran, pembuatan portal tagihan, pemrosesan webhook sukses bayar, dan pembatalan.
*   `invite-user`: Mengirim email undangan anggota tim baru beserta token validasi yang aman.
*   `delete-account`: Penghapusan akun pengguna secara permanen beserta pembersihan data relasional (termasuk penyimpanan awan).
*   `seo-metadata` & `sitemap`: Pembuat sitemap dan penyeimbang metadata dinamis untuk perayapan bot mesin pencari (SEO optimization).
