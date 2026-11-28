# Glossary

Istilah proyek satset. Hanya arti, tanpa detail implementasi.

- **Gateway kebijakan:** inti `/api/db` yang memeriksa setiap request terhadap kebijakan tabel sebelum membangun SQL.
- **Kebijakan tabel:** aturan per tabel tentang operasi, kolom, scope, dan limit yang diizinkan.
- **Scope atom:** satu syarat akses baris: `owner`, `public`, `authed`, `teamMember`, atau `role`.
- **Kolom server-only:** kolom yang tidak pernah bisa ditulis lewat `/api/db`.
- **Registri RPC:** daftar tertutup fungsi RPC yang boleh dipanggil klien.
- **Passphrase enkripsi:** rahasia buatan user, terpisah dari password login, untuk membuka DEK.
- **DEK:** kunci data acak per user yang mengenkripsi catatan.
- **KEK:** kunci yang membungkus DEK, diturunkan dari passphrase atau dari kunci pemulihan.
- **Bungkusan:** DEK yang terenkripsi oleh KEK, satu-satunya bentuk DEK yang disimpan server.
- **Kunci pemulihan:** 32 byte acak yang ditampilkan sekali untuk membuka DEK bila passphrase lupa.
- **Keyring lama:** kunci lama dari `userId:email` dan variannya, dipakai hanya untuk migrasi.
- **Format v3:** format catatan terenkripsi DEK, `v3|<keyId>|iv|ct`.
- **Penjaga tulis v3:** aturan server yang menolak tulisan selain v3 setelah user pindah.
- **Catatan tak terbaca:** catatan lama yang tidak terbuka dengan kunci lama mana pun, ditandai `unreadable`.
- **Skema baseline:** DDL D1 produksi tanpa data, dipakai migrasi repo dan tes.
- **Tes kontrak:** tes yang memastikan setiap panggilan tabel atau RPC klien tetap diizinkan.
- **Tes serangan:** tes yang memastikan akses terlarang ditolak dan merah di `origin/main`.
- **Pohon publik (public tree):** berkas ter-track di `main` repo privat setelah merge migrasi, diekspor apa adanya ke repo publik.
- **Gerbang ekspor (export gate):** cek lokal sekali jalan bahwa pohon publik cocok dengan manifest dan tidak memuat string terlarang.
- **Leak-scan:** skrip CI yang gagal bila ada data pribadi atau nilai berbentuk rahasia yang tidak terdaftar, atau path terlarang.
- **Flag kreator (creator flag):** jawaban server bahwa pemanggil adalah akun pemilik, diturunkan dari secret Pages.
- **Kotak masuk tersegel (sealed inbox):** catatan agen yang dienkripsi ke kunci publik per user dan hanya dibuka oleh web app.
