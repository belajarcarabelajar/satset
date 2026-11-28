# Panduan Struktur & Penulisan Blog Post (Satset Notetaking)

Dokumen ini berisi panduan lengkap tentang struktur dan komponen pembuatan blog yang efektif di platform **Satset Notetaking**, disesuaikan dengan fitur CMS dan Editor WYSIWYG berbasis Tiptap yang telah diimplementasikan. Panduan ini dirancang untuk menarik pembaca, mempertahankan keterlibatan mereka, dan memaksimalkan SEO.

**Penanda Audiens:**

- 🖊️ **Penulis/Kontributor** — panduan gaya bahasa, struktur konten, SEO copywriting
- ⚙️ **Teknis** — catatan API, format HTML, integrasi CMS, schema markup
- 🎨 **Visual/Desainer** — panduan cover blog, tipografi, komposisi gambar

---

## 1. Komponen Pra-Konten

Sebelum pembaca membaca isi blog Anda, mereka terlebih dahulu menemukan elemen-elemen berikut di mesin pencari atau media sosial. Di CMS Satset, ini diatur pada panel metadata atau saat pembuatan post.

- **Title Tag & URL Slug**
  - **Fungsi:** Title tag adalah teks biru yang muncul di hasil pencarian Google. URL slug adalah alamat spesifik dari post tersebut.
  - **Panduan:** Usahakan di bawah 60 karakter, letakkan keyword utama di awal, dan buat deskripsi yang jelas. URL slug (slug di Satset otomatis digenerate atau bisa dikustomisasi) harus pendek, menggunakan tanda hubung, dan mengandung kata kunci utama.
- **Meta Description/Caption**
  - **Fungsi:** Teks ringkas yang muncul di bawah judul di hasil pencarian. Sangat berpengaruh terhadap click-through rate (CTR).
  - **Panduan:** Isi *excerpt* atau meta description dengan ringkasan yang menarik. Jika tidak diisi dengan baik, blog Anda bisa mendapat nol traffic meskipun berada di halaman pertama Google.
- **Header Image (Cover Image)**
  - **Fungsi:** Gambar utama yang ditarik oleh platform sosial saat blog dibagikan.
  - **Panduan:** Gunakan fitur upload gambar di Satset Editor. Gambar yang menarik (thumbnail) meningkatkan kemungkinan orang mengklik link Anda.
  - **⚙️ Domain gambar:** Gunakan URL persis seperti yang dikembalikan Supabase Storage (`getPublicUrl`), yaitu `https://api.belajarcarabelajar.com/storage/v1/object/public/blog-images/covers/nama-file.png`. **Jangan** memakai `media.belajarcarabelajar.com`: sejak 2026-10-10 host itu bukan lagi CDN Supabase (melayani bucket R2 proyek lain). Aplikasi web memetakan URL `api.`/`media.` lama ke route `/api/storage/…` lewat `toMediaUrl()`.

---

## 2. Struktur Konten (Di Dalam WYSIWYG Editor)

Gunakan fitur editor kaya teks (Tiptap) di Satset untuk memaksimalkan komponen-komponen berikut:

### Judul (H1)

- Judul atau **H1 (Heading 1)** adalah hal pertama yang dilihat pembaca saat membuka halaman blog.
- **Aturan SEO & Rendering:** Hanya gunakan **SATU H1 per posting**. Di Satset, judul post yang dimasukkan pada kolom judul CMS akan dirender secara eksternal sebagai H1 di halaman publik. **Oleh karena itu, DILARANG KERAS menuliskan ulang judul utama atau menggunakan tag H1 di dalam kotak konten artikel (Body Content)**. Biarkan judul hanya ditulis satu kali di kolom yang disediakan agar tidak terjadi judul ganda yang merusak estetika dan SEO.

### Pendahuluan (Introduction)

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

- Pendahuluan harus langsung menjawab pertanyaan utama pembaca atau mendefinisikan topik.
- **Formula Hook–Pain–Promise:**
  1. Mulai dengan pertanyaan *genuine* yang membuka diskusi, statistik mengejutkan, atau cerita yang *relatable* (Hook).

     > **Catatan tentang kalimat tanya:** Pertanyaan pembuka yang sungguh-sungguh mengundang rasa ingin tahu pembaca tetap diperbolehkan di bagian Hook ini. Larangan di Bagian 8 hanya berlaku untuk kalimat tanya retoris konfirmasi seperti "kan?", "paham?", "gitu?" — bukan untuk pertanyaan pembuka yang bermakna.
  2. Tunjukkan bahwa Anda memahami masalah pembaca (Pain).
  3. Jelaskan apa yang akan mereka pelajari atau dapatkan dari artikel ini (Promise).
- **Panduan:** Cukup 3–4 kalimat di awal paragraf dan sertakan kata kunci utama secara alami.

### Subheading (H2 & H3)

- Subheading memecah konten menjadi bagian-bagian yang mudah dipindai. Editor Satset mendukung format Heading 2 dan Heading 3 penuh.
- **Penggunaan:** Gunakan **H2** untuk bagian utama dan **H3** untuk poin pendukung di bawahnya. Tambahkan subheading setiap 200–300 kata untuk menghindari blok teks yang terlalu besar.
- **Tips:**
  - Masukkan kata kunci secara natural.
  - Buat deskriptif dan spesifik (hindari judul generik seperti "Detail" atau "Lainnya").
  - Setiap heading harus menjawab pertanyaan, memperkenalkan langkah, atau menandai fokus yang jelas.

---

## 3. Body Content (Isi Utama)

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

Ini adalah inti blog yang benar-benar menjawab pertanyaan atau membantu pembaca memecahkan masalah. Manfaatkan toolbar di WYSIWYG Editor Satset untuk formatting:

- **Paragraf pendek:** Maksimal 2–4 kalimat per paragraf agar mudah dibaca, terutama di perangkat mobile.
- **Bullet points & numbered lists:** Gunakan untuk membuat informasi lebih mudah dicerna (fitur list di editor).
- **Nada percakapan:** Tulis seolah Anda sedang berbicara dengan seseorang, hindari jargon yang rumit.
- **Contoh & data pendukung:** Sertakan contoh nyata, studi kasus, atau statistik untuk membangun kredibilitas.
- **Elemen visual:** Editor Satset memungkinkan Anda meletakkan gambar *inline* dan menyisipkan tabel/video. Tambahkan visual untuk memecah teks dan memperkaya konten.

> **Catatan Teknis API & CMS:** ⚙️ Editor berbasis Tiptap kami menyajikan dan membaca konten dalam format **HTML murni terstruktur** bukan Raw Markdown. Jika kamu (atau asisten teknis AI) melakukan *insert* artikel secara terprogram langsung ke *database* via *backend script*, **kamu WAJIB melakukan konversi isi `content.md` menjadi kode HTML secara lokal dengan *library* seperti `marked` sebelum ditransfer ke *database***. Jangan menyuntikkan *Markdown* mentah (`#`, `**`) langsung ke kolom `content` tabel `blog_posts` karena akan merusak *rendering layout* di halaman publik.
>
> **Catatan UX/SEO:** Panjang ideal blog post saat ini umumnya berkisar antara 1.500–2.500 kata, tergantung kompleksitas topik.

### Panduan Gambar Inline

🖊️🎨 *Bagian ini ditujukan untuk Penulis/Kontributor dan Desainer.*

Saat menyisipkan gambar di dalam body artikel (bukan cover), perhatikan panduan berikut:

- **Format file:** Utamakan **WebP** untuk performa loading terbaik. Gunakan PNG untuk gambar dengan teks atau transparansi, dan JPEG untuk foto.
- **⚙️ Domain gambar:** Simpan URL gambar apa adanya dari Supabase Storage (`https://api.belajarcarabelajar.com/storage/v1/object/public/…`). Jangan menulis ulang ke `media.belajarcarabelajar.com` (bukan CDN Supabase lagi sejak 2026-10-10); jika ada baris lama berdomain `media.`, ganti ke `api.` dengan `REPLACE` di database.
- **Ukuran file:** Maksimal **200 KB** per gambar inline. Kompres gambar sebelum diupload menggunakan tools seperti Squoosh atau TinyPNG.
- **Rasio aspek:** Gunakan **16:9** untuk gambar lebar (screenshot, diagram) dan **4:3** untuk gambar persegi. Hindari gambar potret (tinggi > lebar) di dalam body artikel kecuali memang diperlukan secara kontekstual.
- **Penamaan file (SEO):** Gunakan nama file deskriptif dengan tanda hubung, mengandung kata kunci yang relevan. Contoh: `cara-membuat-catatan-efektif-satset.webp` — bukan `IMG_20240101.jpg` atau `screenshot1.png`.
- **Alt text:** Wajib diisi dengan deskripsi singkat dan natural yang menjelaskan isi gambar. Alt text membantu SEO dan aksesibilitas *screen reader*. Contoh: `alt="Tampilan editor catatan Satset dengan format bullet point"`.

---

## 4. Tautan (Internal & External Links)

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

Tautan membantu navigasi, memperkuat SEO, dan mendistribusikan *PageRank*. Gunakan fitur insert link di editor:

| Jenis Link | Fungsi | Tips |
| --- | --- | --- |
| **Internal Link** | Menghubungkan ke post blog lain (atau fitur Satset). | Gunakan *anchor text* deskriptif, jangan gunakan "klik di sini". |
| **External Link** | Menghubungkan ke sumber terpercaya di luar situs. | Set agar terbuka di *tab baru*. Membantu membangun kepercayaan dan meningkatkan sinyal E-E-A-T. |

### Strategi Internal Linking

- **Jumlah:** Sertakan **2–5 internal link** per artikel (sesuaikan dengan panjang artikel; artikel pendek 1.500 kata cukup 2–3 link, artikel panjang 2.500+ kata bisa 4–5 link).
- **Anchor text:** Gunakan frasa deskriptif yang relevan dengan isi halaman tujuan, bukan frasa generik. Contoh yang benar: `"cara membuat sistem catatan harian"` — bukan `"baca selengkapnya"` atau `"klik di sini"`.
- **Relevansi kontekstual:** Letakkan internal link hanya di momen yang relevan secara konteks, bukan dipaksakan masuk di sembarang kalimat.
- **Struktur silo:** Artikel dalam kategori yang sama harus saling terhubung. Artikel "payung" (topik luas) menghubungi artikel "turunan" (sub-topik), dan sebaliknya. Ini membangun otoritas topik (*topical authority*) di mata mesin pencari.
- **Hindari link rusak:** Pastikan semua URL tujuan sudah *published* dan aktif sebelum artikel dipublikasi.

---

## 5. Call-to-Action (CTA)

CTA memandu pembaca ke langkah selanjutnya. Sebuah blog yang efektif memiliki beberapa CTA:

- **CTA lembut di tengah:** Tautan internal menyarankan artikel terkait.
- **CTA utama di akhir:** Tindakan terpenting (misalnya: "Coba Satset Notetaking Sekarang" atau pendaftaran newsletter).
- **CTA visual (jika ada):** Gunakan tombol atau format teks tebal di akhir.

---

## 6. Kesimpulan (Conclusion) & FAQ

- **Kesimpulan:** Jangan sekadar menulis "Terima kasih sudah membaca." Rekap poin utama secara singkat dalam 3–4 baris, tegaskan manfaat membaca artikel tersebut, lalu arahkan mereka ke CTA.
- **FAQ Section (Optional tapi Sangat Disarankan):** Bagian FAQ membantu blog muncul di fitur "People Also Ask" Google. Tulis pertanyaan yang sering ditanyakan audiens dan jawab secara ringkas dan tepat. Format menggunakan Heading (H2 atau H3).

---

## 7. Elemen Pendukung Tambahan (Penting untuk Satset)

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

- **Manajemen Kategori & Tag:** Jangan lupa assign Kategori dan Tag sebelum *publish* untuk struktur *silo* dan navigasi yang baik di dalam website.
- **Status (Draft / Published):** Manfaatkan status Draft selama artikel masih dalam tahap penyusunan atau review.
- **Grammar & Spelling:** Baca ulang minimal dua kali; tulisan yang rapi merefleksikan kualitas platform.
- **Mobile-Friendly:** Paragraf pendek dan formatting rapi di WYSIWYG akan langsung dirender responsif oleh frontend Satset. Selalu isi alt text pada gambar yang di-upload agar ramah pembaca *screen reader* (dan mesin pencari).

### ⚙️ Alur Otomatis: Membuat Draft via Script (AI Operator & Teknis)

Jika instruksi menyebut *"simpan sebagai draft"*, **wajib gunakan skrip berikut** — jangan insert manual ke database:

> **Prasyarat Skrip**: Pastikan file `.env` atau `.env.local` di root project telah memiliki 3 variabel berikut:
>
> - `VITE_SUPABASE_URL` (URL project)
> - `SUPABASE_SERVICE_ROLE_KEY` (Kunci rahasia dari Project Settings -> API)
> - `VITE_CREATOR_USER_ID` (UUID dari akun penulis di Authentication -> Users)

**1. Buat file .md di folder drafts/** dengan frontmatter:

```markdown
---
title: "Judul Artikel"
slug: judul-artikel-slug
meta_description: "Deskripsi singkat SEO."
tags: "Tag1, Tag2, Tag3"
---

Isi artikel dalam format Markdown...
```

**2. Generate cover image** sesuai panduan Section 9. Simpan ke lokasi yang diketahui.

**3. Jalankan skrip** dari root repository:

```bash
bun scripts/insert-draft.ts drafts/nama-file.md /path/to/cover.png
```

Skrip otomatis menangani:

- Konversi Markdown → **HTML** via marked (wajib agar rendering frontend benar)
- Upload cover ke log-images/covers/ Supabase Storage
- URL gambar disimpan apa adanya dari Supabase Storage (`https://api.belajarcarabelajar.com/storage/v1/object/public/…`)
- Insert ke log_posts dengan status: 'draft' (tidak langsung publish)
- Assign tag otomatis dari field  ags frontmatter

> **DILARANG** menyisipkan Markdown mentah (##, **) langsung ke kolom content. Jika insert dilakukan secara manual, **wajib konversi dulu ke HTML** menggunakan marked atau setara.

### Panduan SEO Lanjutan

⚙️🖊️ *Bagian ini relevan untuk Penulis dan tim Teknis.*

- **Schema Markup (Structured Data):** CMS Satset menghasilkan *Article schema* secara otomatis untuk setiap post yang dipublikasi. Namun, agar schema berfungsi maksimal, pastikan field berikut diisi dengan benar di CMS: judul artikel, meta description, cover image, tanggal publikasi, dan nama penulis. Untuk artikel FAQ, gunakan format heading H2/H3 yang konsisten agar *FAQ schema* dapat dikenali mesin pencari dan tampil di fitur "People Also Ask" Google.
- **Canonical URL:** Jika konten artikel akan di-*syndicate* atau diposting ulang di platform lain (misalnya Medium, LinkedIn), hubungi tim teknis untuk memastikan *canonical tag* sudah diarahkan ke URL blog Satset. Ini mencegah penalti konten duplikat dari Google. Jangan pernah mempublikasi konten identik di dua tempat tanpa *canonical*.
- **Update Konten Lama:** Artikel yang performanya menurun (traffic turun >30% selama 3 bulan berturut-turut) perlu di-*refresh*. Cara melakukannya: perbarui statistik dan data yang sudah usang, tambahkan internal link ke artikel baru yang relevan, perkuat seksi yang kurang mendalam, dan perbarui tanggal "Last Updated" di CMS. Jangan ganti URL slug artikel lama — ini akan menghancurkan semua backlink yang sudah ada.

### Panduan Konten Evergreen vs. Time-Sensitive

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

Sebelum menulis, tentukan jenis konten yang akan dibuat karena ini memengaruhi gaya penulisan dan strategi pemeliharaan:

| Aspek | Evergreen | Time-Sensitive |
| --- | --- | --- |
| **Definisi** | Konten yang tetap relevan bertahun-tahun (tips, tutorial, panduan dasar) | Konten yang terkait tren, berita, atau event tertentu |
| **Kata kunci** | Kata kunci dengan volume stabil dan persaingan terukur | Kata kunci tren (*trending keywords*), biasanya volume tinggi sesaat |
| **Gaya penulisan** | Hindari referensi waktu spesifik ("bulan lalu", "tahun ini"). Gunakan frasa netral waktu ("saat ini", "dalam praktik modern"). | Sebutkan konteks waktu secara eksplisit ("per Februari 2026", "di kuartal Q1 2026") |
| **Pemeliharaan** | Review dan *refresh* setiap 6–12 bulan | Tandai dengan label "time-sensitive" di CMS; review dalam 1–3 bulan |
| **Contoh topik** | "Cara membuat sistem catatan yang efektif", "Teknik belajar aktif untuk pelajar" | "Fitur baru Satset versi 2.x", "Tren notetaking app di 2026" |

### Panduan Aksesibilitas Konten

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

- **Urutan heading:** Jangan melompati level heading. Urutan yang benar: H1 (judul) → H2 (bagian utama) → H3 (sub-bagian) → H4 (bila diperlukan). **Jangan** lompat dari H2 langsung ke H4.
- **Link deskriptif:** Teks link harus menjelaskan tujuan halaman, bukan frasa generik. Contoh benar: `"Pelajari cara kerja enkripsi end-to-end Satset"` — bukan `"klik di sini"`.
- **Alt text gambar:** Sudah dibahas di Bagian 3. Pastikan semua gambar memiliki alt text yang bermakna.
- **Kontras warna teks:** Jika menggunakan teks berwarna di dalam artikel (misalnya via color picker di editor), pastikan rasio kontras minimal 4.5:1 terhadap latar belakangnya (standar WCAG AA).
- **Tabel:** Selalu tambahkan baris header (`<thead>`) pada tabel agar *screen reader* dapat mengidentifikasi kolom dengan benar.

---

## 8. Panduan Gaya Bahasa (Language Style)

🖊️ *Bagian ini ditujukan untuk Penulis/Kontributor.*

Bikin konten seperti mengajari teman dekat sambil mengopi (Indonesian Conversational Style). Ketika menulis, wajib mengikuti pedoman berikut ini:

**✅ Yang Harus Dilakukan:**

- **Bahasa santai:** Tidak kaku dan komunikatif.
- **Variasi panjang kalimat:** Gunakan kalimat pendek atau panjang agar tidak monoton.
- **Tone tulisan:** Jujur, empati, dan *playful* — tetapi tetap otoritatif. Keseimbangan ini bisa dicapai dengan menggunakan kalimat pernyataan yang tegas namun disampaikan dengan bahasa sehari-hari. Lihat contoh di bawah.
- **Analogi visual AKURAT:** Setiap elemen analogi harus cocok 1:1 dengan konsep asli secara logis, tanpa kontradiksi atau *false equivalence*.
- **Garis pemisah:** Format tulisan menggunakan garis pemisah untuk memperjelas batas antar segmen konten.
- **Spasi bernapas (ruang jeda):** Beri spasi yang cukup (baris kosong) agar halaman tidak terlihat sesak.
- **Penekanan penting (KAPITAL):** Gunakan huruf kapital HANYA untuk kata penting (maksimal 1 sampai 3 kata saja per kalimat).
- **Singkatan:** Wajib sertakan kepanjangan pada penyebutan pertama (*first mention*), kecuali pengguna/pembaca sudah mengetahuinya.
- **Istilah teknis dan SEO:** Pertahankan dalam Bahasa Inggris (contoh: *anchor text*, *schema markup*, *evergreen*). Istilah umum yang bisa diterjemahkan dengan baik, gunakan Bahasa Indonesia (contoh: "ruang jeda" bukan "breathing room", "mudah dikenali sekilas" bukan "glanceable").

**❌ Pantangan (Jangan Dilakukan):**

- **Kalimat bertele-tele:** Hindari basa-basi dan narasi yang terlalu panjang.
- **Penggunaan sapaan 'Lo':** DILARANG KERAS menggunakan kata 'Lo' pada tulisan, cukup gunakan kata 'KAMU' saja.
- **Emoji berlebihan:** Jangan gunakan emoji yang berlebihan atau terlalu *lebay*.
- **Teks duplikat:** Jangan tampilkan teks yang berulang, tumpang tindih, atau menumpuk.
- **Kalimat tanya retoris konfirmasi:** Hindari kalimat tanya yang hanya berfungsi sebagai konfirmasi atau basa-basi, seperti "kan?", "gitu?", "simpel kan?", "paham?". **Catatan penting:** Larangan ini TIDAK berlaku untuk pertanyaan pembuka yang *genuine* di bagian Hook pendahuluan (lihat Bagian 2). Pertanyaan yang sungguh-sungguh membuka diskusi atau membangkitkan rasa ingin tahu pembaca tetap diperbolehkan di sana.
- **Gunakan pernyataan tegas:** Gunakan kalimat pernyataan tegas yang meng-edukasi, bukan sekadar konfirmasi.
- **Prompt Leakage:** DILARANG KERAS memuat instruksi referensi tentang prompt AI itu sendiri di hasil tulisan akhir blog.

**Contoh Keseimbangan Santai & Tegas:**

| ❌ Terlalu Kaku | ❌ Terlalu Santai (Kehilangan Otoritas) | ✅ Seimbang |
| --- | --- | --- |
| "Penggunaan spasi kosong merupakan elemen desain tipografi yang krusial dalam meningkatkan keterbacaan dokumen digital." | "Pokoknya kasih spasi aja banyak-banyak ya, biar enak dibacanya, hehe." | "Spasi bukan kemewahan — itu syarat biar tulisanmu bisa dibaca sampai habis." |
| "Pemilihan kata kunci primer harus dilakukan berdasarkan analisis volume pencarian dan tingkat kompetisi." | "Cari keyword yang banyak dicari orang tapi saingannya dikit, gitu deh." | "Pilih kata kunci yang sering dicari tapi belum penuh sesak pesaingnya — di situlah peluangmu." |

---

## 9. Panduan Membuat Cover Blog (AI Image Generator)

🎨 *Bagian ini ditujukan untuk Desainer/AI Operator.*

Khusus untuk *generate* gambar cover blog menggunakan AI (seperti Gemini), peran AI HANYA TERBATAS PADA MENGHASILKAN GAMBAR COVER BLOG BERDASARKAN INPUT PENGGUNA. AI bertindak sebagai spesialis *visual branding* yang menghasilkan cover blog modern. **WAJIB menggunakan dimensi 1:1** Tujuannya adalah menarik perhatian pembaca dan merepresentasikan inti topik melalui visual yang *impactful* dengan tema *raw sketch design* dalam Bahasa Indonesia.

**Konsep Visual & Desain:**

- **AKURAT & LOGIS:** Setiap elemen harus *match* 1:1 dengan topik blog secara logis, tanpa kontradiksi atau *false equivalence*. Desain harus *balance*.
- **WAJIB menggunakan dimensi 1:1** dengan komposisi horizontal/landscape di dalam kanvas — artinya semua elemen kunci (headline, sub-headline, ilustrasi) harus tersusun secara **horizontal dari kiri ke kanan**, bukan vertikal dari atas ke bawah. Ini memastikan gambar tetap terbaca penuh saat di-*crop* menjadi *thumbnail* landscape oleh platform.
- **Elemen Minimal tapi Powerful:** Gunakan hanya 1 *headline* utama, 1 *sub-headline* (opsional), dan 1-2 icon/ilustrasi pendukung yang relevan sebagai *visual anchor*.
- **BUKAN Infografis:** Fokus pada VISUAL IMPACT, bukan kepadatan informasi. Hindari memasukkan diagram, *flowchart*, atau penjelasan panjang. Visual harus cukup besar pelengkap (terlihat jelas di *thumbnail* kecil).
- **Batasan Teks:** Maksimal 8-10 kata di *headline* utama dan 5-8 kata di *sub-headline*.
- **Warna & Palet:** Gunakan *grayscale style* yang konsisten dengan tema materi (perhatikan Hue, Saturation, Value, CMYK, hingga elemen Gradient). HINDARI latar belakang coklat dan ungu — kedua warna ini tidak sesuai dengan *brand identity* Satset Notetaking yang mengutamakan palet monokromatik bersih dan modern.
- **Accent color untuk variasi seri merata:** Agar cover seri tidak terkesan monoton, tambahkan satu warna *accent* yang digunakan secara terbatas (misalnya aksen biru atau hijau *muted*) tanpa mengubah dominasi *grayscale*.

**Tipografi:**

- **Hierarki Jelas:** *Headline* utama menggunakan *extra-bold/black sans-serif* (36-48pt, dominan & *eye-catching*); *sub-headline* menggunakan *medium/semi-bold* (20-26pt); *tagline*/label kecil (12-14pt).
- **Kombinasi Font:** Pilih kombinasi font yang harmonis dengan *readability* tinggi, maksimal 2 jenis. Contoh: *sans-serif* modern untuk headline (Poppins Black / Inter Bold) atau font *display* untuk penekanan kuat, dipadukan dengan *sans-serif* netral (Open Sans) untuk *sub-headline*. **Catatan:** Jika menggunakan AI image generator, tidak semua generator dapat merender font spesifik dengan akurasi tinggi. Dalam hal ini, minta AI menggunakan gaya tipografi yang *mirip* (extra-bold sans-serif) dan lakukan penyesuaian manual jika diperlukan.
- **Kontras & Spasi:** Terapkan kontras hitam tajam (`#000000`) dengan *background* minimal rasio 4.5:1 (standar WCAG). Gunakan variasi *font weight* untuk membedakan struktur tanpa mengubah ukuran font secara drastis. Sesuaikan *kerning, leading*, dan *tracking* (lebih lebar untuk *uppercase*, normal untuk *sub-headline*).
- **Focal Point:** *Headline* WAJIB menjadi *focal point* utama yang bisa dibaca dalam 2 detik pertama. Gunakan *color accent*, *background box*, atau *uppercase* untuk *emphasis*.

**Komposisi & Layout:**

- **Komposisi Horizontal dalam Kanvas 1:1:** Meski aspek rasio kanvas adalah **1:1 (square)**, seluruh komposisi harus dirancang **secara horizontal (landscape)** — headline di sisi KIRI, ilustrasi di sisi KANAN — bukan bertumpuk vertikal. Ini memastikan gambar tetap terbaca penuh saat platform memotong gambar menjadi *thumbnail* landscape (16:9 atau 4:3).
- **Crop Safety Zone — KRITIS:** Semua elemen penting (headline, sub-headline, ilustrasi utama) **WAJIB berada di dalam area tengah horizontal**: yaitu antara **25% dari atas hingga 75% dari atas** kanvas. Area 0–25% (top) dan 75–100% (bottom) hanya boleh diisi oleh elemen sekunder atau *white space*. Pelanggaran aturan ini akan menyebabkan teks terpotong saat ditampilkan sebagai *card thumbnail*.
- **Ruang jeda:** Sisakan minimal 30% area untuk *white space*.
- **Visual Flow:** Gunakan *Rule of Thirds* untuk penempatan *focal point* dan *Z-Pattern* untuk mengarahkan mata (*headline* → visual → *sub-headline* → *branding*).
- **Safe Zone Tepi:** Semua elemen penting **berada minimal 80px dari tepi gambar** agar tidak terpotong saat *crop* di berbagai platform (dinaikkan dari 60px untuk margin lebih aman).

**Konsistensi & Aturan Khusus:**

- Jika membuat seri cover untuk topik serupa, pastikan warna tema, *style* icon/ilustrasi, dan font *family* selalu terjaga (mudah dikenali sekilas berdasarkan *cognitive load theory*).
- **Istilah Teknis:** JANGAN terjemahkan istilah teknis khusus (misalnya "Attachment Style") ke bahasa Indonesia.
- Jika permintaan terlalu umum, spesialis harus membuat asumsi logis berdasarkan standar branding blog untuk topik tersebut.

**🤖 Prinsip Otomasi Agent (Operational SOP):**

Bagi AI Agent yang membantu pengelolaan blog, proses pembuatan dan *upload* harus mengikuti standar berikut secara otomatis tanpa instruksi berulang:

- **Koneksi MCP**: Selalu gunakan koneksi Supabase MCP untuk interaksi database.
- **Media Upload**: Jika fitur *direct upload* tidak tersedia di MCP, buat skrip pemroses otomatis (`tmp_upload.ts`) untuk mengunggah ke bucket `blog-images` di bawah path `covers/`.
- **URL gambar**: Pastikan URL yang disimpan di database memakai domain `https://api.belajarcarabelajar.com/` (bukan `media.`, yang bukan CDN Supabase lagi sejak 2026-10-10).
- **Eksigensi Metadata**: Secara otomatis sesuaikan `featured_image` pada tabel `blog_posts` segera setelah *upload* berhasil.
- **Pembersihan**: Hapus aset lama atau aset dari bucket sementara (seperti `broken`) setelah migrasi ke struktur permanen selesai.

**Watermark WAJIB:**

- Di pojok kanan bawah tambahkan `@belajarcarabelajar` (semi-transparan). Hanya tulis *handle*-nya saja. Handle `@belajarcarabelajar` adalah akun resmi Satset Notetaking di media sosial — watermark ini berfungsi sebagai identitas brand pada semua aset visual yang dipublikasi.

### Gaya Bahasa pada Teks Cover (Indonesian Conversational Style)

Sama halnya dengan teks blog, *headline* gambar harus terkesan mengajak teman membaca sesuatu yang menarik.

**✅ Yang Harus Dilakukan:**

- **Bahasa santai:** Tidak kaku, tetapi tetap singkat dan *punchy*.
- **Tone tulisan:** Jujur, empati, dan *playful*.
- **Penekanan kunci:** Gunakan KAPITAL & **BOLD** untuk 1-2 kata kunci utama di *headline*.
- **Singkatan:** Wajib sertakan kepanjangan pada *first mention* (kecuali pengguna sudah memberikan keduanya di *input*).

**❌ Pantangan pada Gambar:**

- Kalimat panjang bertele-tele (cover butuh *headline* singkat & *powerful*).
- Penggunaan sapaan 'Lo' (GUNAKAN 'KAMU' SAJA).
- Teks yang duplikat, tumpang tindih, atau menumpuk di dalam gambar.
- Menggunakan kalimat/pertanyaan retoris konfirmasi (seperti "kan?", "gitu?", "simpel kan?", "paham?"). Gunakan pernyataan tegas.
- **Prompt Leakage:** Jangan ada referensi tentang instruksi/prompt AI pada gambar itu sendiri. PENTING: Jangan menyebutkan instruksi teknis berwujud angka seperti "margin 80px", "25% crop zone", atau "30% white space" di dalam *prompt image generator*, karena AI bisa keliru menggambar garis dimensi dan angka-angka tersebut ke dalam desain visual. Cukup instruksikan untuk memusatkan elemen dan memberikan ruang kosong secara natural.
- Menggunakan kata "konten" pada *headline* (gunakan alternatif seperti "Memahami [Topik]").
- Membuat penjelasan/konsep panjang dalam bentuk *body text* (itu tugas artikel utamanya).
- Menggunakan kata "Kesimpulan" di bagian mana pun pada gambar.

---

> *Dokumen panduan ini ditujukan bagi internal tim, penulis, atau kontributor CMS Blog Satset Notetaking. (Updated: 2026)*

---

## Lampiran A: Checklist Pre-Publish

🖊️ *Gunakan checklist ini sebagai tinjauan akhir sebelum menekan tombol "Publish".*

### Metadata & SEO

- [ ] Title tag diisi, di bawah 60 karakter, mengandung kata kunci utama di awal
- [ ] Meta description diisi, ringkas dan menarik klik, mengandung kata kunci utama
- [ ] URL slug pendek, menggunakan tanda hubung, mengandung kata kunci (auto-generate atau dikustomisasi)
- [ ] Cover image sudah diupload (1200×675px, format WebP/PNG, ukuran < 200 KB)
- [ ] Kategori dan Tag sudah di-assign
- [ ] Canonical URL sudah dipastikan benar (terutama jika artikel disindikasi ke platform lain)

### Konten

- [ ] Artikel mengandung SATU H1 (dari kolom judul CMS) — tidak ada H1 di dalam body
- [ ] Pendahuluan mengikuti formula Hook–Pain–Promise
- [ ] Subheading H2/H3 ditempatkan setiap 200–300 kata
- [ ] Urutan heading tidak melompati level (tidak ada H2 → H4 langsung)
- [ ] Panjang artikel antara 1.500–2.500 kata
- [ ] Tidak ada kalimat bertanya retoris konfirmasi ("kan?", "paham?", dll.)
- [ ] Tidak ada penggunaan sapaan 'Lo'
- [ ] Singkatan sudah ada kepanjangannya pada penyebutan pertama

### Gambar Inline

- [ ] Semua gambar inline berformat WebP/PNG/JPEG, ukuran < 200 KB
- [ ] Semua gambar sudah memiliki alt text yang deskriptif dan natural
- [ ] Nama file gambar deskriptif dan mengandung kata kunci relevan

### Tautan

- [ ] Terdapat 2–5 internal link dengan anchor text deskriptif
- [ ] External link diset terbuka di tab baru
- [ ] Tidak ada link rusak (semua URL tujuan aktif)

### CTA & Struktur Akhir

- [ ] Ada CTA lembut di tengah artikel (internal link ke artikel terkait)
- [ ] Ada CTA utama di akhir artikel
- [ ] Kesimpulan merekap poin utama dan mengarahkan ke CTA
- [ ] FAQ section sudah ada (jika topik memungkinkan)

### Teknis & Aksesibilitas

- [ ] Konten dalam format HTML (bukan Markdown mentah) di database
- [ ] Artikel sudah dibaca ulang minimal 2 kali untuk grammar dan ejaan
- [ ] Artikel terlihat rapi di tampilan mobile (paragraf pendek, spasi cukup)

---

## Lampiran B: Changelog Panduan

| Versi | Tanggal | Perubahan |
| --- | --- | --- |
| 1.1 | Februari 2026 | Ditambahkan: klarifikasi kontradiksi larangan kalimat tanya vs. formula Hook; panduan gambar inline; strategi internal linking; konten evergreen vs. time-sensitive; SEO lanjutan (schema, canonical, update konten); panduan aksesibilitas; perbaikan Bagian 9 (penjelasan larangan warna, catatan font AI, klarifikasi handle watermark, panduan accent color); konsolidasi duplikasi aturan gaya bahasa; penanda audiens; checklist pre-publish; changelog |
| 1.0 | 2026 | Versi awal panduan |
