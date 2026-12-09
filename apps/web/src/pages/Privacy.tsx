/**
 * @file Privacy policy page.
 *
 * @route /privacy
 * @access Public
 * @exports Privacy — Default page component rendering the full privacy policy document.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Shield, Lock, Scale, Database, Eye, Cookie, Server, Globe, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { BackToTop } from "@/components/ui/back-to-top";
import { securityClaims, SECURITY_LIMIT_TOPICS } from "@/content/securityClaims";

/**
 * Privacy policy page component.
 *
 * Renders the full privacy policy document covering data collection, client-side
 * encryption practices, cookie usage, third-party services, and compliance with
 * Indonesian personal data protection law (UU PDP).
 *
 * @route /privacy
 * @returns The Privacy page UI.
 */
const Privacy = () => {
  const navigate = useNavigate();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/privacy`;
  const title = "Kebijakan Privasi - Satset Note-taking";
  const description = "Kebijakan privasi Satset Note-taking. Kami melindungi data Anda dengan enkripsi sisi klien (client-side encryption) menggunakan AES-GCM 256-bit dan praktik privasi terbaik sesuai UU Pelindungan Data Pribadi Indonesia.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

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
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />

        {/* Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": description,
            "url": pageUrl,
            "dateModified": "2026-02-17",
            "isPartOf": {
              "@type": "WebSite",
              "name": "Satset Note-taking",
              "url": siteUrl
            },
            "author": {
              "@type": "Person",
              "name": "Iwan Kurniawan",
              "url": "https://belajarcarabelajar.com"
            }
          })}
        </script>
      </Helmet>

      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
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
                  <Shield className="h-8 w-8 text-blue-600" />
                  Kebijakan Privasi
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Terakhir diperbarui: 28 November 2026
                </p>
              </div>
            </div>

            {/* Introduction */}
            <Card className="mb-6">
              <CardContent className="pt-6">
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  Di <strong>Satset Note-taking</strong>, privasi Anda adalah prioritas utama kami.
                  Kebijakan privasi ini menjelaskan bagaimana kami mengumpulkan, menggunakan, dan melindungi
                  informasi Anda saat menggunakan layanan kami. Kebijakan ini disusun berdasarkan
                  {" "}<strong>Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)</strong>{" "}
                  Republik Indonesia, serta mengacu pada prinsip-prinsip <strong>General Data Protection Regulation (GDPR)</strong>{" "}
                  sebagai referensi standar internasional.
                </p>
              </CardContent>
            </Card>

            {/* Client-Side Encryption */}
            <Card className="mb-6 border-2 border-green-200 dark:border-green-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-6 w-6 text-green-600" />
                  Enkripsi Sisi Klien (Client-Side Encryption)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Catatan Anda dilindungi dengan <strong>enkripsi sisi klien</strong> sebelum dikirim ke server kami.
                  Berikut cara kerja teknis enkripsi kami:
                </p>
                <ul className="list-disc list-inside space-y-2 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Judul dan isi catatan dienkripsi di perangkat (browser) Anda menggunakan algoritma <strong>AES-GCM 256-bit</strong></li>
                  <li>Kunci data Anda dibungkus oleh kunci yang diturunkan dari passphrase enkripsi menggunakan <strong>PBKDF2</strong> dengan SHA-256 dan 600.000 iterasi; passphrase ini terpisah dari password login</li>
                  <li>Setiap operasi enkripsi menggunakan <strong>IV acak 96-bit</strong> yang unik; catatan format lama (v1 dan v2) juga memakai <strong>salt acak 128-bit</strong> sampai dienkripsi ulang</li>
                  <li>Kunci data yang sudah dibuka bersifat <strong>non-extractable</strong> dan disimpan di IndexedDB perangkat Anda, sehingga raw key bytes tidak dapat diekspor oleh kode JavaScript</li>
                  <li>Server kami hanya menyimpan ciphertext judul dan isi catatan serta kunci yang terbungkus</li>
                </ul>
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mt-4">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    <strong>⚠️ Transparansi Penting:</strong> {securityClaims.summary}
                  </p>
                  <p className="text-sm font-semibold text-yellow-800 dark:text-yellow-200 mt-3 mb-1">Batasan yang perlu Anda ketahui:</p>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-yellow-800 dark:text-yellow-200">
                    {SECURITY_LIMIT_TOPICS.map((topic) => (
                      <li key={topic}>{securityClaims.limits[topic]}</li>
                    ))}
                  </ul>
                  <p className="text-sm text-yellow-800 dark:text-yellow-200 mt-3">{securityClaims.notEncrypted}</p>
                </div>
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    <strong>⚠️ Penting:</strong> {securityClaims.limits.lostKeys} Simpan kunci pemulihan Anda di tempat yang aman.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Legal Basis */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Scale className="h-6 w-6 text-indigo-600" />
                  Dasar Hukum Pemrosesan Data
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-gray-700 dark:text-gray-300">
                  Sesuai UU PDP Pasal 20 dan GDPR Pasal 6, kami memproses data pribadi Anda berdasarkan dasar hukum berikut:
                </p>
                <div className="space-y-3">
                  <div className="border-l-4 border-indigo-500 pl-4">
                    <h4 className="font-semibold">Persetujuan (Consent)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Saat Anda mendaftar dan menggunakan layanan kami, serta saat Anda secara opsional menggunakan
                      fitur AI untuk generate title dan label.
                    </p>
                  </div>
                  <div className="border-l-4 border-indigo-500 pl-4">
                    <h4 className="font-semibold">Pelaksanaan Perjanjian (Contractual Necessity)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Pemrosesan data yang diperlukan untuk menyediakan layanan note-taking kepada Anda,
                      termasuk penyimpanan catatan terenkripsi dan sinkronisasi antar perangkat.
                    </p>
                  </div>
                  <div className="border-l-4 border-indigo-500 pl-4">
                    <h4 className="font-semibold">Kepentingan yang Sah (Legitimate Interest)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Pengumpulan data teknis (alamat IP, log aktivitas) untuk keamanan sistem,
                      deteksi fraud, dan peningkatan layanan berbasis data agregat anonim.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Data Collection */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-6 w-6 text-blue-600" />
                  Informasi yang Kami Kumpulkan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h3 className="font-semibold text-lg mb-2">1. Informasi Akun</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Alamat email (untuk autentikasi dan komunikasi)</li>
                    <li>User ID unik yang dihasilkan sistem</li>
                    <li>Tanggal pembuatan akun</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">2. Konten yang Anda Buat</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li><strong>Catatan Anda (terenkripsi)</strong> — disimpan dalam bentuk ciphertext di server kami menggunakan AES-GCM 256-bit</li>
                    <li>Metadata catatan: tanggal pembuatan, tanggal modifikasi, status pin, status arsip</li>
                    <li>Label dan tag yang Anda buat</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">3. Data Teknis</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Informasi perangkat (tipe browser, sistem operasi)</li>
                    <li>Alamat IP (untuk keamanan dan deteksi fraud)</li>
                    <li>Log aktivitas (waktu login, akses API)</li>
                    <li>Cookie dan data penyimpanan lokal (lihat bagian Cookie)</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">4. Data AI Processing (Opsional)</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Fitur AI bersifat <strong>opsional</strong> — hanya aktif saat Anda secara eksplisit menggunakannya</li>
                    <li>Saat Anda menggunakan fitur AI (judul, label, ringkasan, atau asisten menulis), isi catatan tersebut (maksimal 12.000 karakter) dikirim ke Anthropic (Claude) untuk diproses</li>
                    <li>{securityClaims.limits.aiPhoto}</li>
                    <li>Saat Anda menggunakan fitur transkripsi suara, rekaman audio dikirim ke Cloudflare Workers AI (model Whisper) untuk diubah menjadi teks</li>
                    <li>Pemrosesan oleh Anthropic tunduk pada{" "}<a href="https://www.anthropic.com/legal/commercial-terms" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Commercial Terms Anthropic</a>{" "}dan{" "}<a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Privacy Policy Anthropic</a></li>
                    <li>Kami tidak menyimpan respons AI di server kami</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* How We Use Data */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-6 w-6 text-purple-600" />
                  Bagaimana Kami Menggunakan Informasi Anda
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc list-inside space-y-2 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Menyediakan, mengoperasikan, dan memelihara layanan Satset Note-taking</li>
                  <li>Menyinkronkan catatan Anda di berbagai perangkat</li>
                  <li>Meningkatkan keamanan dan mencegah penyalahgunaan layanan</li>
                  <li>Mengirim notifikasi penting terkait layanan (pembaruan kebijakan, downtime, dll)</li>
                  <li>Menganalisis penggunaan layanan untuk peningkatan fitur (data agregat & anonim)</li>
                  <li>Memproses permintaan AI untuk generate title dan label (hanya jika Anda menggunakan fitur tersebut)</li>
                </ul>
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mt-4">
                  <p className="text-sm text-blue-800 dark:text-blue-200">
                    <strong>Kami TIDAK PERNAH:</strong>
                  </p>
                  <ul className="list-disc list-inside text-sm text-blue-800 dark:text-blue-200 ml-4 mt-2">
                    <li>Menjual data pribadi Anda kepada pihak ketiga</li>
                    <li>Menggunakan catatan Anda untuk keperluan iklan atau pemasaran</li>
                    <li>Membagikan konten catatan Anda tanpa persetujuan eksplisit dari Anda</li>
                    <li>Menggunakan data Anda untuk training model AI</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* Cookie Policy */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Cookie className="h-6 w-6 text-orange-600" />
                  Kebijakan Cookie
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Kami menggunakan cookie dan teknologi penyimpanan lokal untuk:
                </p>
                <div className="space-y-3">
                  <div>
                    <h4 className="font-semibold">Cookie Esensial (Wajib)</h4>
                    <ul className="list-disc list-inside text-gray-700 dark:text-gray-300 ml-4 text-sm">
                      <li>Session authentication token — untuk menjaga Anda tetap login</li>
                      <li>Kunci enkripsi lokal — disimpan di browser Anda, tidak dikirim ke server</li>
                      <li>Preferensi dark mode dan UI</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold">Local Storage</h4>
                    <ul className="list-disc list-inside text-gray-700 dark:text-gray-300 ml-4 text-sm">
                      <li>Cache catatan untuk akses offline</li>
                      <li>Draft yang belum tersimpan</li>
                      <li>Preferensi sorting dan filter</li>
                    </ul>
                  </div>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Kami <strong>tidak menggunakan</strong> cookie pelacakan (tracking cookies) atau cookie pihak ketiga
                  untuk keperluan iklan. Anda dapat menghapus cookie melalui pengaturan browser, namun ini akan
                  menghapus sesi login Anda dan kunci enkripsi lokal.
                </p>
              </CardContent>
            </Card>

            {/* Third-Party Services */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="h-6 w-6 text-red-600" />
                  Layanan Pihak Ketiga
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Kami menggunakan layanan pihak ketiga berikut untuk mengoperasikan Satset Note-taking:
                </p>
                <div className="space-y-3">
                  <div className="border-l-4 border-blue-500 pl-4">
                    <h4 className="font-semibold">Cloudflare (D1 dan Pages)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Menyimpan data akun dan catatan terenkripsi Anda di jaringan Cloudflare, serta menjalankan
                      server aplikasi kami.
                      <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline ml-1">
                        Privacy Policy Cloudflare →
                      </a>
                    </p>
                  </div>
                  <div className="border-l-4 border-orange-500 pl-4">
                    <h4 className="font-semibold">Anthropic / Claude (Fitur AI Opsional)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Memproses isi catatan untuk judul, label, ringkasan, dan asisten menulis, hanya saat Anda menggunakan fitur AI.
                      Juga membaca teks dari foto yang Anda pilih untuk fitur foto ke teks; Satset tidak menyimpan foto itu.
                      <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline ml-1">
                        Privacy Policy Anthropic →
                      </a>
                    </p>
                  </div>
                  <div className="border-l-4 border-green-500 pl-4">
                    <h4 className="font-semibold">Cloudflare Workers AI (Transkripsi Suara)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Mengubah rekaman suara menjadi teks dengan model Whisper: rekaman audio Anda dikirim ke Cloudflare Workers AI, hanya saat Anda menggunakan fitur transkripsi suara.
                      <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline ml-1">
                        Privacy Policy Cloudflare Workers AI →
                      </a>
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Cross-Border Data Transfer */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="h-6 w-6 text-teal-600" />
                  Transfer Data Lintas Batas
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Sesuai UU PDP Pasal 56 dan GDPR Pasal 44-49, kami menginformasikan bahwa data Anda
                  dapat ditransfer dan diproses di luar wilayah Republik Indonesia melalui layanan pihak ketiga berikut:
                </p>
                <div className="space-y-2 text-gray-700 dark:text-gray-300">
                  <ul className="list-disc list-inside space-y-1 ml-4">
                    <li><strong>Cloudflare</strong>: data akun dan catatan terenkripsi disimpan di jaringan Cloudflare, yang dapat berada di luar wilayah Indonesia</li>
                    <li><strong>Anthropic</strong>: isi catatan dan foto yang dikirim ke fitur AI diproses oleh Anthropic, perusahaan yang berbasis di Amerika Serikat (hanya saat fitur AI digunakan)</li>
                    <li><strong>Cloudflare Workers AI</strong>: rekaman audio yang dikirim ke fitur transkripsi suara diproses di jaringan Cloudflare, yang dapat berada di luar wilayah Indonesia (hanya saat fitur itu digunakan)</li>
                  </ul>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Kami memastikan bahwa setiap penyedia layanan pihak ketiga memiliki kebijakan pelindungan data
                  yang memadai. Catatan Anda selalu dalam kondisi terenkripsi saat disimpan di server manapun.
                </p>
              </CardContent>
            </Card>

            {/* User Rights - UU PDP & GDPR */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Hak Anda (UU PDP & GDPR)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-gray-700 dark:text-gray-300 mb-3">
                  Sesuai dengan UU PDP Pasal 5-13 dan GDPR, Anda memiliki hak sebagai subjek data pribadi untuk:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                  <li><strong>Akses:</strong> Meminta informasi tentang data pribadi Anda yang kami proses (UU PDP Pasal 6)</li>
                  <li><strong>Perbaikan:</strong> Memperbaiki data pribadi yang tidak akurat atau tidak lengkap (UU PDP Pasal 7)</li>
                  <li><strong>Penghapusan:</strong> Menghapus akun dan seluruh data Anda — gunakan fitur "Delete Account" di halaman Profile (UU PDP Pasal 8)</li>
                  <li><strong>Portabilitas:</strong> Mengekspor semua catatan Anda dalam format teks (UU PDP Pasal 11)</li>
                  <li><strong>Penarikan Persetujuan:</strong> Menarik kembali persetujuan pemrosesan data kapan saja (UU PDP Pasal 9)</li>
                  <li><strong>Keberatan:</strong> Mengajukan keberatan atas pemrosesan data tertentu (UU PDP Pasal 10)</li>
                  <li><strong>Pembatasan:</strong> Meminta pembatasan pemrosesan data pribadi Anda (UU PDP Pasal 11)</li>
                </ul>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-4">
                  Untuk menggunakan hak-hak ini, hubungi kami di:{" "}
                  <a href="mailto:iwan@belajarcarabelajar.com" className="text-blue-600 hover:underline">
                    iwan@belajarcarabelajar.com
                  </a>
                  . Kami akan merespons permintaan Anda dalam waktu maksimal <strong>3×24 jam</strong> sesuai ketentuan UU PDP.
                </p>
              </CardContent>
            </Card>

            {/* Data Retention */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Penyimpanan Data</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc list-inside space-y-2 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Catatan Anda disimpan selama akun Anda aktif</li>
                  <li>Catatan yang diarsipkan tetap tersimpan hingga Anda menghapusnya secara permanen</li>
                  <li>Saat Anda menghapus akun, semua data Anda (termasuk catatan terenkripsi) akan dihapus permanen dalam 30 hari</li>
                  <li>Backup data untuk disaster recovery disimpan maksimal 90 hari</li>
                  <li>Log aktivitas untuk keamanan disimpan maksimal 12 bulan</li>
                </ul>
              </CardContent>
            </Card>

            {/* Security */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Keamanan Data</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 mb-3">
                  Kami mengimplementasikan langkah-langkah keamanan teknis dan organisasi untuk melindungi data Anda:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Enkripsi sisi klien dengan AES-GCM 256-bit dan PBKDF2 key derivation (600.000 iterasi)</li>
                  <li>HTTPS/TLS untuk enkripsi data in-transit</li>
                  <li>Autentikasi email yang aman dengan token sesi bertanda tangan (JWT)</li>
                  <li>Kunci enkripsi non-extractable (tidak dapat diekspor dari browser)</li>
                  <li>Access control dan monitoring untuk mencegah akses tidak sah</li>
                  <li>Backup rutin dengan enkripsi</li>
                </ul>
              </CardContent>
            </Card>

            {/* Breach Notification */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-6 w-6 text-red-600" />
                  Notifikasi Kebocoran Data
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Sesuai UU PDP Pasal 46 dan GDPR Pasal 33-34, apabila terjadi kebocoran data pribadi (data breach),
                  kami akan:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Memberitahukan kepada Anda (subjek data) secara tertulis dalam waktu <strong>3×24 jam</strong> sejak kebocoran terdeteksi</li>
                  <li>Melaporkan insiden kepada lembaga terkait sesuai ketentuan UU PDP</li>
                  <li>Menyampaikan informasi tentang: jenis data yang bocor, kronologi kejadian, langkah mitigasi yang diambil, dan upaya pemulihan</li>
                  <li>Mengambil langkah teknis untuk menghentikan dan memperbaiki kebocoran sesegera mungkin</li>
                </ul>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Perlu dicatat bahwa catatan Anda tersimpan dalam bentuk terenkripsi (ciphertext). Jika terjadi kebocoran database,
                  pihak yang tidak berwenang hanya akan memperoleh ciphertext, bukan konten catatan asli Anda.
                </p>
              </CardContent>
            </Card>

            {/* Children's Privacy */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Privasi Anak-anak</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300">
                  Layanan kami tidak ditujukan untuk anak-anak di bawah usia 17 tahun tanpa persetujuan orang tua atau wali.
                  Sesuai dengan UU PDP Pasal 25, pemrosesan data pribadi anak memerlukan persetujuan dari orang tua
                  atau wali yang sah. Jika Anda mengetahui bahwa anak Anda telah menggunakan layanan kami
                  tanpa persetujuan Anda, silakan hubungi kami dan kami akan menghapus data tersebut.
                </p>
              </CardContent>
            </Card>

            {/* Changes to Policy */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Perubahan Kebijakan Privasi</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300">
                  Kami dapat memperbarui Kebijakan Privasi ini dari waktu ke waktu.
                  Perubahan akan diposting di halaman ini dengan tanggal "Terakhir diperbarui" yang baru.
                  Untuk perubahan material yang berdampak signifikan pada hak-hak Anda, kami akan memberikan
                  notifikasi email setidaknya <strong>14 hari</strong> sebelum perubahan berlaku efektif.
                </p>
              </CardContent>
            </Card>

            {/* Governing Law */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Scale className="h-6 w-6 text-gray-600" />
                  Hukum yang Berlaku & Penyelesaian Sengketa
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Kebijakan Privasi ini diatur oleh dan ditafsirkan sesuai dengan hukum yang berlaku
                  di <strong>Republik Indonesia</strong>, khususnya:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi</li>
                  <li>Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik (beserta perubahannya)</li>
                  <li>Peraturan pelaksana terkait lainnya yang berlaku</li>
                </ul>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Setiap sengketa yang timbul dari atau berkaitan dengan Kebijakan Privasi ini akan
                  diselesaikan melalui musyawarah terlebih dahulu. Jika tidak tercapai kesepakatan,
                  sengketa akan diselesaikan melalui <strong>Pengadilan Negeri Bandung</strong>, Jawa Barat, Indonesia.
                </p>
              </CardContent>
            </Card>

            {/* Contact */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Hubungi Kami</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 mb-3">
                  Jika Anda memiliki pertanyaan, permintaan, atau keluhan tentang Kebijakan Privasi ini
                  atau pemrosesan data pribadi Anda, silakan hubungi kami:
                </p>
                <div className="space-y-2 text-gray-700 dark:text-gray-300">
                  <p><strong>Penanggung Jawab Data Pribadi:</strong> Iwan Kurniawan</p>
                  <p><strong>Email:</strong> <a href="mailto:iwan@belajarcarabelajar.com" className="text-blue-600 hover:underline">iwan@belajarcarabelajar.com</a></p>
                  <p><strong>Website:</strong> <a href="https://belajarcarabelajar.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">belajarcarabelajar.com</a></p>
                  <p><strong>Lokasi:</strong> Bandung, Jawa Barat, Indonesia</p>
                </div>
              </CardContent>
            </Card>

            {/* Back Button */}
            <div className="flex justify-center">
              <Button onClick={() => navigate(-1)} variant="outline" className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </Button>
            </div>
          </div>
        </div>
      </div>
      <BackToTop />
    </>
  );
};

export default Privacy;
