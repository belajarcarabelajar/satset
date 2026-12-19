# Ringkasan Keamanan

Keadaan setelah Fase A dan Fase B rencana keamanan E2EE (November 2026).
Dokumen ini hanya
memuat hal yang bisa dicek di kode dan tes repo ini. Versi sebelumnya masih
menggambarkan kebijakan database dan Edge Function dari backend lama yang sudah tidak dipakai.

## Status

| Area | Status | Detail |
| :--- | :--- | :--- |
| `/api/db` | Gateway kebijakan, tolak secara default | Setiap tabel produksi (40) dan `user_keys` (migrasi `0003`) punya kebijakan di `server/policy/tables.ts`. Tabel tanpa kebijakan, kolom yang tidak dikenal, dan RPC yang tidak terdaftar di `server/policy/rpc.ts` ditolak. Nama tabel dan kolom di SQL hanya berasal dari kebijakan, bukan dari request; semua nilai di-bind. |
| Data user lain | Terbatas | Profil user lain hanya `id`, `display_name`, dan `avatar_url`. `user_stats` (leaderboard) bisa dibaca semua user yang login. Post blog draf, terhapus, atau terjadwal tidak tampil untuk publik. |
| Kolom peran dan paket | Hanya server | `role`, `is_banned`, `blog_role`, `forum_role`, dan `plan_tier` tidak bisa ditulis dari klien. `is_pinned` dan `is_locked` thread forum hanya bisa diubah moderator atau admin forum, termasuk di thread milik sendiri. |
| Upsert | Tidak menghapus kolom lain | `ON CONFLICT(pk) DO UPDATE` menggantikan `INSERT OR REPLACE`. |
| Token sesi | JWT HS256, berlaku 30 hari | Satu modul, `server/auth/jwt.ts`. Tanpa secret cadangan: bila `JWT_SECRET` kosong, server menjawab 500. Token lama tanpa `exp` ditolak, jadi setiap sesi lama logout sekali. |
| Respons 401 di klien | Sesi dihapus, antrean tetap | Catatan lokal dan antrean sinkronisasi tidak dihapus, jadi perubahan offline terkirim setelah login lagi. |
| Storage | Login wajib untuk menulis | Maksimal 5 MB. Hanya png, jpeg, webp, dan gif, dicek dari magic bytes. Pengguna hanya menulis ke prefix miliknya; `blog-images/` hanya untuk penulis blog. Semua respons memakai `X-Content-Type-Options: nosniff`. |
| Login Google | Hanya email terverifikasi, bukan akun berpassword | Akun yang sudah ada ditautkan hanya bila Google mengirim `email_verified: true` dan profilnya tidak punya password. Pendaftaran tidak memverifikasi email, jadi profil berpassword bisa saja dibuat orang lain; pemiliknya masuk memakai password. Email dicocokkan tanpa membedakan huruf besar-kecil. JSON sesi di `<script>` callback di-escape. |
| Pesan error | Generik | Endpoint auth, `notes`, dan `functions` menjawab 500 dengan `{error: "Internal error", code: "internal"}`, tanpa teks D1 atau exception. |
| Enumerasi email | Jawaban sama untuk semua email | Pendaftaran, kirim ulang verifikasi, dan login tidak membedakan email yang belum terdaftar, yang menunggu verifikasi, dan yang sudah punya akun. Login dengan password yang benar untuk profil yang belum terverifikasi dijawab 400 `Invalid credentials`, sama seperti password salah; form login menawarkan kirim ulang link verifikasi. Undangan tim (`409 already_registered`) masih membedakannya, karena butuh login terverifikasi dan memakai kuota undangan harian. |
| Batas laju auth | 15 menit per bucket (migrasi `0009`) | Login: 10 percobaan per email dan 30 per IP. Pendaftaran: 10 per IP. Ganti password, ganti email, dan konfirmasi ganti email: 10 per akun. Lewat batas dijawab 429 `rate_limited` dengan `Retry-After`, sama untuk email yang terdaftar dan yang tidak. Bucket disimpan sebagai hash SHA-256 di `auth_rate`. Bila tabel itu belum ada atau gagal dibaca, request diteruskan dan nama error dicatat. Batas per email ikut menahan pemiliknya: orang yang terus mengirim 11 percobaan tiap 15 menit dengan email itu bisa menahan login password akun tersebut selama ia terus melakukannya. Login Google tidak ikut dibatasi. |
| Email unik | Indeks unik `lower(trim(email))` (migrasi `0010`) | Pendaftaran yang kalah balapan dijawab sama seperti email yang sudah terdaftar. Login Google menautkan profil pemenang. Konfirmasi ganti email yang bentrok dijawab 409 `email_taken`. |
| Pendaftaran | Kolom peran diisi server | `role`, `forum_role`, dan `blog_role` diisi nilai bawaan (`user`, `member`, `reader`) oleh server, tidak pernah dari request. |
| Logout | Kirim dulu, lalu hapus data lokal | Perubahan yang tertunda dicoba dikirim. Bila masih ada yang belum terkirim, pengguna diminta konfirmasi sebelum data lokal dihapus. |
| Enkripsi catatan | E2EE berbasis passphrase | Setiap pengguna punya kunci data (DEK) AES-GCM 256 acak. Server hanya menyimpan dua salinan terbungkus di `user_keys`: dengan passphrase (PBKDF2-SHA256, 600.000 iterasi) dan dengan kunci pemulihan (HKDF). Passphrase, kunci pemulihan, dan DEK tidak pernah dikirim. Di perangkat, DEK disimpan di IndexedDB sebagai kunci yang tidak bisa diekspor. Judul dan isi catatan, draf, dan antrean offline ditulis sebagai `v3|keyId|iv|ct`. Tanpa passphrase dan kunci pemulihan, catatan tidak bisa dipulihkan oleh siapa pun. |
| Catatan lama | Dimigrasi di perangkat | Setelah unlock, catatan berformat lama (kunci dari `userId:email`) ditulis ulang ke v3 di perangkat, termasuk item lokal yang belum terkirim, sebelum apa pun di-push. Catatan yang tidak terbuka ditandai dan ditampilkan, tidak dikirim. RPC `e2ee_complete_migration` baru menyetel `migrated_at` bila tidak ada lagi catatan lama. `profiles.encryption_salt` tetap disimpan, supaya perangkat lain masih bisa membuka item lama yang belum terkirim; salt itu bukan rahasia. |
| Penjaga di server | Hanya v3 setelah migrasi | Setelah `migrated_at` di-set, judul atau isi catatan yang tidak kosong dan bukan v3 ditolak 409 (`v3_required`) lewat `/api/db` dan `/api/notes`. Sebelum migrasi, dan selama tabel `user_keys` belum ada di produksi, penulisan tidak berubah. |
| Pencarian | Di perangkat | `search_notes` dihapus dari server. Pencarian berjalan atas catatan yang sudah didekripsi di memori; kata kunci tidak keluar dari perangkat. |
| Link share | Kunci di fragmen URL | Setiap share memakai kunci baru yang dibuat di perangkat. Server hanya menyimpan ciphertext; kunci ada di bagian `#k=` link, yang tidak dikirim browser ke server. `shared_notes.key_hex` tidak lagi diterima. |
| Fitur AI | Izin per perangkat, label tetap | Teks catatan dikirim ke fitur AI hanya setelah pengguna menyetujui dialog izin di perangkat itu, dan aksi AI diberi label permanen. Teks yang dikirim ke AI keluar dari perlindungan E2EE. |
| Telegram | Teks polos sampai diimpor | Pesan bot masuk ke `telegram_inbox` sebagai teks polos (Telegram juga melihatnya). Perangkat mengenkripsinya ke v3 saat impor, lalu menghapus baris inbox. |
| Inbox agen AI | Tersegel di mesin agen | Agen (MCP server atau CLI) mengenkripsi catatan di mesinnya ke kunci publik inbox milik pengguna (ECDH P-256, HKDF-SHA256, AES-256-GCM) dan mengirim amplop ke `POST /api/agent/inbox` dengan API key yang hanya bisa menulis. Server tidak pernah melihat teks catatan dari agen. Yang dilihat server: ukuran dan waktu tiap item, API key mana yang menulis, kunci publik inbox dan id kuncinya, serta label setelah catatan diimpor (label catatan tidak dienkripsi). Kunci privat inbox disimpan terbungkus DEK; perangkat yang terbuka mengimpor item jadi catatan v3 lalu menghapus barisnya. Rincian: [AGENT_API.md](AGENT_API.md). |
| Obsidian Sync | Key baca, dekripsi di perangkat | Plugin `satset-obsidian-sync` 2.0.0 menyinkronkan catatan satu arah (Satset ke Obsidian) lewat `GET /api/sync/key`, `/api/sync/notes`, dan `/api/sync/ids` dengan key baca (scope `notes:read`, dibuat lewat **Buat Key Baca** di halaman Integrations, tampil sekali, bisa dicabut; paket Pro atau Team). Server hanya mengembalikan ciphertext catatan dan DEK yang terbungkus passphrase, tanpa salinan yang terbungkus kunci pemulihan. Plugin membuka DEK dengan passphrase dan mendekripsi catatan di perangkat. Hanya key baca yang dikirim; passphrase tidak pernah dikirim dan disimpan sebagai teks polos di `data.json` plugin. Key baca yang bocor memberi penyerang ciphertext dan sasaran tebakan passphrase offline (PBKDF2-SHA256, 600.000 iterasi). Catatan yang sudah tersinkron tersimpan di vault sebagai file Markdown teks polos, jadi lindungi vault dengan enkripsi disk. Halaman Obsidian Sync lama di aplikasi sudah dihapus. Rincian: [SYNC_API.md](SYNC_API.md). |

## Belum ditangani

Rinciannya ada di bagian Follow-ups kedua plan.

- Selama aplikasi terbuka dan kunci aktif, catatan terdekripsi ada di cache `sessionStorage`. Cache itu dikosongkan saat logout dan saat perangkat tidak punya kunci.

- `is_banned` belum ditegakkan.
- Hapus akun belum menghapus `subscriptions` (catatan billing) serta `forum_threads`, `forum_replies`, dan `team_members` (konten bersama, menunggu keputusan pemilik). Tabel data user lainnya dan baris `profiles` sudah dihapus.
## Tes

- `bun test server/test`: D1 diganti SQLite yang dibuat dari skema produksi (`server/test/prod-schema.sql`), ditambah migrasi yang belum dijalankan di produksi (`PENDING_IN_PROD` di `server/test/d1Sqlite.ts`) bila tes membutuhkannya. Isinya tes serangan ke gateway, tes kontrak yang menjalankan setiap panggilan tabel dari `apps/web/src` sebagai pemilik barisnya, serta tes storage, JWT, dan login Google.
- `bun scripts/extract-client-calls.ts --check` gagal bila ada panggilan klien baru yang belum tercatat. Langkah ini jalan di CI.

## Aturan kerja

- Tabel baru butuh entri kebijakan sebelum klien bisa memakainya.
- Jangan jalankan `bun run db:migrate:remote` ke produksi (lihat `migrations/README.md`).
- Secret dipasang lewat `wrangler pages secret put`, tidak ditulis di kode atau `wrangler.toml`.
