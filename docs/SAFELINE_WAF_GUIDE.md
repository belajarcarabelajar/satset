# Panduan Implementasi dan Manajemen Safeline WAF

Dokumen ini berisi panduan komprehensif tentang penerapan, pengelolaan, dan pengoptimalan Web Application Firewall (WAF) menggunakan **Chaitin SafeLine** untuk melindungi infrastruktur aplikasi *Satset Notetaking* dari serangan siber (seperti SQL Injection, XSS, Path Traversal, dll.).

---

## 1. Instalasi dan Aktivasi

SafeLine umumnya diinstal pada infrastruktur hosting menggunakan Docker dan Docker Compose.

### Persyaratan Sistem

- Sistem Operasi: Linux (Ubuntu, Debian, CentOS, AlmaLinux)
- RAM: Minimal 2GB (Direkomendasikan 4GB ke atas)
- Storage: Minimal 20GB (Disarankan SSD)
- Docker dan Docker Compose terinstal.

### Langkah Instalasi Otomatis

Jalankan perintah berikut di terminal server/hosting untuk memulai proses instalasi instalasi SafeLine WAF secara otomatis menggunakan *bash script* bawaan mereka:

```bash
bash -c "$(curl -fsSLk https://waf.chaitin.com/release/latest/setup.sh)"
```

**Catatan:**

- Script ini akan meminta port akses ke dashboard admin (biasanya port `9443`).
- WAF secara *default* membinding port 80/443. Pastikan aplikasi berada di port selain itu (misal `8080`), atau ubah port forwarding Docker / *Reverse Proxy* (misalnya Nginx) yang mengarahkan trafik ke WAF.

### Menyambungkan Situs

1. Akses dashboard SafeLine via `https://<ip-server>:9443`.
2. Login menggunakan kredensial yang ditampilkan setelah proses instalasi selesai atau buat akun admin baru dari terminal sesuai panduan instalasi.
3. Masuk ke tab **Protected Sites** -> **Add Site**.
4. Masukkan *Domain Name* yang digunakan (misalnya `satsetnote.com`).
5. Pada bagian **Upstream Server**, isi dengan IP dan Port aplikasi eksisting (misalnya `http://127.0.0.1:8080`).

---

## 2. Konfigurasi Aturan Keamanan (Security Rules)

### a. General Attack Protection

SafeLine memanfaatkan mesin deteksi semantik pintar yang meminimalisir *false positive*.

1. Masuk ke **Web Protection** -> **Basic Protection**.
2. Aktifkan **SQL Injection**, **XSS**, **Code Injection**, **Command Injection**, **Path Traversal**, dan **Bot Protection**.
3. Pastikan sensitivitas diatur sesuai kebutuhan (mulai dari level `Medium`, lalu evaluasi saat *tuning* untuk meminimalisir *false positive*).

### b. Pemblokiran IP/Geolokasi Custom

Jika mendapat trafik mencurigakan secara terus menerus:

1. Buka fitur **Access Control** (Blacklist/Whitelist).
2. Tambahkan alamat IP yang ingin diblok secara permanen di tab **IP Blacklist**.
3. (Opsional) Tambahkan *Global Block* untuk negara-negara asal lalu lintas berbahaya pada menu Geolokasi/GeoIP (bila relevan dan bukan dari tempat pengguna berada).

---

## 3. Pemantauan Log (Log Monitoring)

Pemantauan aktivitas adalah lapisan paling krusial untuk mencegah insiden yang terlewat.

1. **Daily Check**: IT Team / Admin harus mengecek Dashboard WAF minimal sehari sekali.
2. Di halaman **Overview / Dashboard**, perhatikan lonjakan **QPS (Query per Second)** dan rasio lalu lintas berbahaya (*Attack Traffic* vs *Normal Traffic*).
3. Di dalam **Traffic** -> **Attack Logs**, pelajari log permintaan yang diblok:
   - Identifikasi jenis ancaman (mis. `sqli`, `xss`).
   - Perhatikan *Rule Triggered* dan sumber ancaman (Alamat IP).
   - Validasi bahwa pemblokiran dilakukan pada serangan, bukan trafik reguler (menghindari False Positive).

---

## 4. Pembaruan Signature Database

Walaupun analitik *zero-day* SafeLine cukup akurat, database pola kerentanan harus di-*update* secara ruti (minimal satu minggu sekali).

1. Pada dashboard SafeLine, pilih menu **Settings** -> **Upgrade** (bila via UI).
2. Direkomendasikan melakukan **Update via Command Line / Cronjob**:
   Jika anda menginstal WAF menggunakan instalasi standar, WAF sudah diatur *auto-update*. Namun untuk pembaruan paksa secara mingguan dan memastikan selalu di versi terbaru, letakkan script ini di `crontab` server (misal tiap minggu hari Minggu jam 02:00 pagi):

   ```cron
   0 2 * * 0 /data/safeline/safeline-cli upgrade
   ```

*(Catatan: pastikan direktori CLI `safeline` disesuaikan dengan direktori instalasi).*

---

## 5. Pemblokiran Otomatis (Auto-Block Request Mencurigakan)

Mengonfigurasi WAF untuk mem-ban penyerang yang terus berusaha mengirim request mencurigakan (mengurangi beban aplikasi/infrastruktur).

1. Buka menu **Frequency Control (Rate Limiting) / Auto-Block**.
2. Tambahkan Auto-Block Policy:
   - **Target:** IP / Subnet Pelaku Serangan
   - **Kondisi:** `Trigger Attack Count >= 50` dalam **1 Menit**.
   - **Action:** `Block & Drop Connection` / `Ban IP`.
   - **Durasi Pemblokiran:** `24 Hours`.

Konfigurasi ini akan meredam *Automated Script* atau *Vulnerability Scanner* yang mencari kelemahan web.

---

## 6. Integrasi dengan Sistem Monitoring Keamanan (SIEM/Grafana)

Untuk melakukan agregasi log WAF dengan monitoring sistem eksisting (misal *ELK Stack*, *Datadog*, atau *Prometheus/Grafana*).

1. **Syslog Integration**:
   - Di SafeLine Dashboard, pergi ke **Settings** -> **Log Forwarding (Syslog)**.
   - Isi tipe server `UDP` atau `TCP` mengarah ke IP SIEM Anda (contoh `10.0.0.10:514`).
   - Format: `JSON`.
2. Jika terhubung melalui Prometheus, integrasikan dashboard Grafana dengan SafeLine Exporter atau tarik *metrics* status service dari container `safeline`.

---

## 7. Penetration Testing (Validasi Efektivitas)

Selalu uji coba bahwa konfigurasi tidak membocorkan celah keamanan. **Pengecualian test**: Hanya uji coba pada server staging atau *low-traffic time* (malam hari):

1. Alat Rekomendasi: `OWASP ZAP` atau `Nikto`.
2. Cara tes manual dasar (gunakan *cURL*):

   ```bash
   # Uji SQL Injection (Seharusnya kembali dengan status 403 Forbidden dari WAF)
   curl -i "https://satsetnote.com/api/users?id=1'%20OR%20'1'='1"

   # Uji XSS
   curl -i "https://satsetnote.com/search?q=<script>alert('hack')</script>"
   ```

3. Perhatikan dashboard SafeLine -> pastikan log percobaan tersebut tercatat dan diblokir.
4. Buat laporan pen-test yang merangkum persentase payload serangan hasil drop dari tes (*WAF Bypass Testing*).

---

## 8. Ringkasan Prosedur Operasional / Pelatihan Tim IT

**Panduan Troubleshooting & Respon Cepat Alert WAF:**

- **Jika ada Alert / Notifikasi lonjakan Attack Log:**
  - Periksa apakah serangan berasal dari satu IP spesifik (segera Ban Manual bila *Auto-Ban* tidak memicu).
  - Periksa endpoint yang sedang diserang, pastikan performa database tetap stabil.
- **Jika pengguna mengeluh fiturnya diblokir / menampilkan pesan *WAF Block* (False Positive):**
  - Masuk ke dashboard **Attack Log**.
  - Temukan IP perangkat pengguna bersangkutan.
  - Cek *Request Content*, periksa apakah ada teks atau file yang terindikasi sama dengan signature (misal: isi konten artikel terdapat string khusus pola SQL).
  - Tambahkan *Whitelist Exception* untuk *Rule ID* / jenis deteksi tersebut **khusus** pada endpoint yang berkaitan. Jangan menonaktifkan keamanan web secara global.
- **Latihan Rutin:** Laksanakan simulasi serangan terkoordinasi (Red Team vs Blue Team) dua kali setahun untuk memastikan kesigapan analisis.
