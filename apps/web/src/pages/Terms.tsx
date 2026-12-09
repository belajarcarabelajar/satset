/**
 * @file Terms of service page.
 *
 * @route /terms
 * @access Public
 * @exports Terms — Default page component rendering the full terms of service document.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, FileText, Scale, AlertTriangle, UserCheck, Shield, Server, Flag } from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { BackToTop } from "@/components/ui/back-to-top";
import { securityClaims, SECURITY_LIMIT_TOPICS } from "@/content/securityClaims";

/**
 * Terms of service page component.
 *
 * Renders the full terms of service covering acceptable use, user rights,
 * account responsibility, subscription terms, service availability, and
 * governing law under Indonesian Republic regulations.
 *
 * @route /terms
 * @returns The Terms page UI.
 */
const Terms = () => {
  const navigate = useNavigate();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/terms`;
  const title = "Syarat dan Ketentuan Layanan - Satset Note-taking";
  const description = "Syarat dan ketentuan penggunaan Satset Note-taking. Pelajari hak dan tanggung jawab Anda sebagai pengguna layanan kami, disusun berdasarkan hukum Republik Indonesia.";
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
                  <Scale className="h-8 w-8 text-blue-600" />
                  Syarat dan Ketentuan Layanan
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
                  Selamat datang di <strong>Satset Note-taking</strong>. Dengan mengakses dan menggunakan layanan kami,
                  Anda setuju untuk terikat dengan Syarat dan Ketentuan Layanan (<em>Terms of Service</em>) berikut.
                  Dokumen ini disusun berdasarkan hukum Republik Indonesia, termasuk{" "}
                  <strong>Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)</strong>,{" "}
                  <strong>Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik (UU ITE)</strong>{" "}
                  beserta perubahannya, serta{" "}
                  <strong>Undang-Undang Nomor 8 Tahun 1999 tentang Perlindungan Konsumen</strong>.
                  Silakan baca dengan saksama sebelum menggunakan layanan kami.
                </p>
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mt-4">
                  <p className="text-sm text-blue-800 dark:text-blue-200">
                    <strong>Penting:</strong> Jika Anda tidak setuju dengan syarat dan ketentuan ini,
                    Anda tidak diperkenankan untuk menggunakan layanan Satset Note-taking.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 1. Acceptance of Terms */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-6 w-6 text-blue-600" />
                  1. Penerimaan Syarat
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Dengan membuat akun atau menggunakan Satset Note-taking, Anda menyatakan bahwa:
                </p>
                <ul className="list-disc list-inside space-y-2 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Anda berusia minimal <strong>17 tahun</strong>, atau memiliki persetujuan yang sah dari orang tua/wali sesuai UU PDP Pasal 25</li>
                  <li>Anda memiliki kapasitas hukum untuk menyetujui perjanjian ini</li>
                  <li>Anda akan menggunakan layanan sesuai dengan hukum yang berlaku di Republik Indonesia</li>
                  <li>Informasi yang Anda berikan saat pendaftaran adalah akurat dan benar</li>
                  <li>Anda telah membaca dan memahami <a href="/privacy" className="text-blue-600 hover:underline">Kebijakan Privasi</a> kami yang merupakan bagian tak terpisahkan dari perjanjian ini</li>
                </ul>
              </CardContent>
            </Card>

            {/* 2. Service Description */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>2. Deskripsi Layanan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Satset Note-taking adalah aplikasi pencatatan berbasis web yang menyediakan fitur:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Pembuatan, penyuntingan, dan penyimpanan catatan dengan enkripsi sisi klien (<em>client-side encryption</em>) menggunakan AES-GCM 256-bit</li>
                  <li>Sinkronisasi otomatis antar perangkat melalui server kami di Cloudflare</li>
                  <li>Pencarian dan organisasi catatan (pin, arsip, label)</li>
                  <li>Fitur AI opsional untuk judul, label, ringkasan, asisten menulis, dan foto ke teks (menggunakan Anthropic Claude)</li>
                  <li>Import file (PDF, DOCX) dan export catatan</li>
                  <li>Perekaman audio untuk catatan</li>
                </ul>
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mt-4">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    <strong>Disclaimer:</strong> Layanan ini disediakan "sebagaimana adanya" (<em>as-is</em>).
                    Kami berhak untuk memodifikasi, menangguhkan, atau menghentikan fitur tertentu dengan
                    pemberitahuan yang wajar kepada pengguna. Lihat Bagian 13 untuk ketentuan pemutusan layanan.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 3. User Account */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserCheck className="h-6 w-6 text-green-600" />
                  3. Akun Pengguna
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h3 className="font-semibold text-lg mb-2">3.1 Pembuatan Akun</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Anda harus mendaftar dengan alamat email yang valid</li>
                    <li>Satu alamat email hanya dapat digunakan untuk satu akun</li>
                    <li>Anda bertanggung jawab untuk menjaga kerahasiaan kredensial login Anda</li>
                    <li>Anda bertanggung jawab atas semua aktivitas yang terjadi di akun Anda</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">3.2 Keamanan Akun</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Jangan membagikan kredensial login Anda kepada siapa pun</li>
                    <li>Segera hubungi kami jika terjadi akses tidak sah ke akun Anda</li>
                    <li>Kunci enkripsi dibuka dengan passphrase enkripsi Anda, terpisah dari password login (lihat Bagian 5)</li>
                    <li>Kami tidak bertanggung jawab atas kerugian akibat kelalaian Anda dalam menjaga keamanan akun</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">3.3 Penghapusan Akun</h3>
                  <p className="text-gray-700 dark:text-gray-300 mb-2">
                    Anda dapat menghapus akun kapan saja melalui halaman Profile. Sesuai{" "}
                    <a href="/privacy" className="text-blue-600 hover:underline">Kebijakan Privasi</a> kami,
                    seluruh data Anda akan dihapus permanen dalam 30 hari setelah penghapusan akun.
                    Kami berhak untuk:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Menangguhkan atau menghapus akun yang melanggar Syarat dan Ketentuan ini</li>
                    <li>Menghapus akun yang tidak aktif selama lebih dari 2 tahun, dengan notifikasi email 30 hari sebelumnya</li>
                    <li>Menghapus akun yang terlibat dalam aktivitas ilegal berdasarkan perintah hukum yang sah</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* 4. User Responsibilities */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-6 w-6 text-orange-600" />
                  4. Tanggung Jawab Pengguna
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h3 className="font-semibold text-lg mb-2">4.1 Penggunaan yang Dilarang</h3>
                  <p className="text-gray-700 dark:text-gray-300 mb-2">
                    Anda <strong>tidak diperbolehkan</strong> menggunakan layanan untuk:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Menyimpan atau membagikan konten yang melanggar hukum Republik Indonesia</li>
                    <li>Melanggar hak cipta, merek dagang, atau hak kekayaan intelektual pihak lain</li>
                    <li>Menyebarkan malware, virus, atau kode berbahaya melalui fitur import/export</li>
                    <li>Melakukan spamming, phishing, atau aktivitas penipuan</li>
                    <li>Mencoba mengakses akun pengguna lain tanpa izin</li>
                    <li>Menggunakan automated tools (bot, scraper) yang membebani infrastruktur layanan tanpa izin</li>
                    <li>Menyalahgunakan fitur AI untuk menghasilkan konten yang melanggar hukum</li>
                    <li>Menggunakan layanan secara berlebihan dengan tujuan mengganggu stabilitas sistem</li>
                  </ul>
                  <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mt-3">
                    <p className="text-sm text-yellow-800 dark:text-yellow-200">
                      <strong>Catatan Transparansi:</strong> Karena catatan Anda dilindungi oleh enkripsi sisi klien,
                      kami tidak dapat memantau atau menyensor isi catatan Anda secara teknis. Penegakan aturan ini
                      dilakukan berdasarkan: (a) metadata akun dan pola penggunaan yang tidak terenkripsi,
                      (b) laporan dari pihak ketiga yang terverifikasi, atau (c) perintah dari otoritas hukum yang berwenang.
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">4.2 Kepemilikan Konten</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Anda memiliki <strong>100% kepemilikan</strong> atas konten catatan Anda</li>
                    <li>Anda bertanggung jawab penuh atas konten yang Anda buat dan simpan</li>
                    <li>Anda memberikan kami lisensi terbatas untuk menyimpan data terenkripsi Anda di server kami sebagai bagian dari penyediaan layanan</li>
                    <li>Kami tidak mengklaim hak apapun atas konten catatan Anda</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">4.3 Penggunaan Wajar (<em>Fair Use</em>)</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Meskipun kami tidak membatasi jumlah catatan secara eksplisit, kami berhak untuk:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Membatasi penggunaan yang berlebihan atau tidak wajar demi stabilitas layanan</li>
                    <li>Menerapkan pembatasan laju (<em>rate limiting</em>) pada panggilan API</li>
                    <li>Membatasi ukuran file unggahan (saat ini: maksimal 10 MB per file)</li>
                    <li>Menghubungi Anda jika penggunaan Anda berdampak signifikan pada performa sistem</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* 5. Client-Side Encryption & Data Risk */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-6 w-6 text-green-600" />
                  5. Enkripsi Sisi Klien & Risiko Kehilangan Data
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Satset Note-taking menggunakan <strong>enkripsi sisi klien</strong> (<em>client-side encryption</em>)
                  dengan algoritma AES-GCM 256-bit. Catatan Anda dienkripsi di perangkat (browser) Anda
                  sebelum dikirim ke server kami.
                </p>
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    <strong>⚠️ Transparansi Penting:</strong> {securityClaims.summary}
                  </p>
                  <p className="text-sm font-semibold text-yellow-800 dark:text-yellow-200 mt-3 mb-1">Batasan yang perlu Anda ketahui:</p>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-yellow-800 dark:text-yellow-200">
                    {SECURITY_LIMIT_TOPICS.map((topic) => (
                      <li key={topic}>{securityClaims.limits[topic]}</li>
                    ))}
                  </ul>
                  <p className="text-sm text-yellow-800 dark:text-yellow-200 mt-3">
                    {securityClaims.notEncrypted} Detail teknis lengkap tersedia di{" "}
                    <a href="/privacy" className="text-yellow-900 dark:text-yellow-100 underline">Kebijakan Privasi</a> kami.
                  </p>
                </div>
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                  <p className="text-sm font-semibold text-red-800 dark:text-red-200 mb-2">Risiko yang Perlu Anda Pahami:</p>
                  <ul className="space-y-2 text-sm text-red-800 dark:text-red-200">
                    <li className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Jika passphrase enkripsi dan kunci pemulihan sama-sama hilang, catatan tidak dapat dipulihkan.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Menghapus data browser menghapus kunci di perangkat itu; Anda perlu memasukkan passphrase lagi.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Gunakan fitur export secara berkala untuk membuat cadangan (<em>backup</em>) catatan Anda
                      </span>
                    </li>
                  </ul>
                </div>
                <p className="text-gray-700 dark:text-gray-300">
                  Dengan menggunakan layanan ini, Anda memahami dan menerima risiko kehilangan data
                  yang terkait dengan enkripsi sisi klien, serta menyetujui bahwa Satset Note-taking
                  tidak bertanggung jawab atas kehilangan data yang disebabkan oleh hilangnya passphrase dan kunci pemulihan.
                </p>
              </CardContent>
            </Card>

            {/* 6. Third-Party Services */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="h-6 w-6 text-red-600" />
                  6. Layanan Pihak Ketiga
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Satset Note-taking menggunakan layanan pihak ketiga berikut. Dengan menggunakan layanan kami,
                  Anda juga tunduk pada syarat dan ketentuan masing-masing pihak ketiga:
                </p>
                <div className="space-y-3">
                  <div className="border-l-4 border-blue-500 pl-4">
                    <h4 className="font-semibold">Cloudflare (D1 dan Pages)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Menyimpan data akun dan catatan terenkripsi Anda di jaringan Cloudflare, serta menjalankan
                      server aplikasi kami.{" "}
                      <a href="https://www.cloudflare.com/website-terms/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        Website Terms Cloudflare →
                      </a>
                    </p>
                  </div>
                  <div className="border-l-4 border-orange-500 pl-4">
                    <h4 className="font-semibold">Anthropic / Claude (Fitur AI Opsional)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Memproses isi catatan (maks. 12.000 karakter) untuk judul, label, ringkasan, dan asisten menulis,
                      hanya saat Anda menggunakan fitur AI secara eksplisit.{" "}
                      {securityClaims.limits.aiPhoto}{" "}
                      <a href="https://www.anthropic.com/legal/commercial-terms" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        Commercial Terms Anthropic →
                      </a>
                    </p>
                  </div>
                  <div className="border-l-4 border-green-500 pl-4">
                    <h4 className="font-semibold">Cloudflare Workers AI (Transkripsi Suara)</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Mengubah rekaman suara menjadi teks dengan model Whisper: rekaman audio Anda dikirim ke Cloudflare Workers AI, hanya saat Anda menggunakan fitur transkripsi suara.{" "}
                      <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                        Privacy Policy Cloudflare Workers AI →
                      </a>
                    </p>
                  </div>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Informasi lengkap tentang pemrosesan data oleh pihak ketiga tersedia di{" "}
                  <a href="/privacy" className="text-blue-600 hover:underline">Kebijakan Privasi</a> kami,
                  termasuk detail tentang transfer data lintas batas (UU PDP Pasal 56).
                </p>
              </CardContent>
            </Card>

            {/* 7. Service Limitations */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>7. Batasan Layanan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <h3 className="font-semibold text-lg mb-2">7.1 Ketersediaan (<em>Availability</em>)</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Kami berusaha menjaga layanan tersedia 24/7, namun tidak menjamin 100% uptime</li>
                    <li>Pemeliharaan terjadwal akan diumumkan sebelumnya jika memungkinkan</li>
                    <li>Kami tidak bertanggung jawab atas gangguan layanan akibat keadaan kahar (<em>force majeure</em>), termasuk namun tidak terbatas pada bencana alam, gangguan internet, atau kebijakan pemerintah</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">7.2 Fitur AI</h3>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Fitur AI bersifat <strong>opsional</strong> dan disediakan oleh Anthropic (Claude)</li>
                    <li>Hasil AI mungkin tidak selalu akurat atau sesuai harapan Anda</li>
                    <li>Kami tidak bertanggung jawab atas kualitas atau keakuratan keluaran AI</li>
                    <li>Kami berhak membatasi, mengubah, atau menghentikan fitur AI dengan pemberitahuan yang wajar</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">7.3 Batas Penyimpanan (<em>Storage Limits</em>)</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Saat ini kami tidak memberlakukan batas penyimpanan secara ketat, namun kami berhak untuk:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li>Menerapkan kuota penyimpanan di masa depan dengan pemberitahuan 30 hari sebelumnya</li>
                    <li>Membatasi ukuran file individual (saat ini: maksimal 10 MB per file unggahan)</li>
                    <li>Membatasi jumlah catatan untuk mencegah penyalahgunaan sistem</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* 8. Intellectual Property */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>8. Hak Kekayaan Intelektual</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <h3 className="font-semibold text-lg mb-2">8.1 Kepemilikan Layanan</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Satset Note-taking, termasuk desain, logo, dan merek dagang adalah milik
                    Iwan Kurniawan (Belajar Cara Belajar) dan dilindungi oleh hukum hak cipta
                    Republik Indonesia (UU No. 28 Tahun 2014 tentang Hak Cipta).
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">8.2 Kepemilikan Konten Anda</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Anda mempertahankan <strong>100% kepemilikan</strong> atas semua catatan dan konten yang Anda buat.
                    Kami tidak mengklaim hak apapun atas konten Anda, baik yang terenkripsi maupun
                    yang telah didekripsi.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">8.3 Lisensi Penggunaan Layanan</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Kami memberikan Anda lisensi terbatas, non-eksklusif, tidak dapat dipindahtangankan
                    (<em>non-transferable</em>) untuk menggunakan layanan sesuai dengan Syarat dan Ketentuan ini.
                    Lisensi ini berlaku selama akun Anda aktif dan akan berakhir saat akun dihapus atau
                    layanan dihentikan.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 9. Disclaimer */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>9. Penyangkalan & Batasan Tanggung Jawab</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg p-4">
                  <p className="text-gray-700 dark:text-gray-300 font-semibold mb-2">
                    Penyangkalan (<em>Disclaimer</em>):
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Layanan ini disediakan "sebagaimana adanya" (<em>as-is</em>) dan "sebagaimana tersedia"
                    (<em>as-available</em>) tanpa jaminan apapun, baik tersurat maupun tersirat.
                    Kami tidak menjamin bahwa layanan akan bebas dari kesalahan (<em>error</em>),
                    aman sepenuhnya, atau tidak pernah terputus.
                  </p>
                </div>

                <div className="bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg p-4">
                  <p className="text-gray-700 dark:text-gray-300 font-semibold mb-2">
                    Batasan Tanggung Jawab (<em>Limitation of Liability</em>):
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Sejauh diizinkan oleh hukum yang berlaku, Satset Note-taking dan pembuatnya
                    (Iwan Kurniawan) tidak bertanggung jawab atas kerugian langsung, tidak langsung,
                    insidental, khusus, atau konsekuensial yang timbul dari penggunaan atau
                    ketidakmampuan menggunakan layanan, termasuk namun tidak terbatas pada
                    kehilangan data, kehilangan keuntungan, atau gangguan aktivitas.
                  </p>
                </div>

                <p className="text-sm text-gray-600 dark:text-gray-400 mt-4">
                  Sesuai dengan UU Perlindungan Konsumen No. 8 Tahun 1999, batasan tanggung jawab
                  di atas tidak mengurangi hak-hak Anda sebagai konsumen yang dilindungi oleh hukum.
                  Beberapa yurisdiksi tidak mengizinkan pembatasan tertentu, sehingga batasan di atas
                  mungkin tidak sepenuhnya berlaku untuk Anda.
                </p>
              </CardContent>
            </Card>

            {/* 10. Indemnification */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>10. Ganti Rugi (<em>Indemnification</em>)</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300">
                  Anda setuju untuk membela dan membebaskan Satset Note-taking serta pembuatnya
                  (Iwan Kurniawan) dari klaim pihak ketiga yang timbul secara langsung dari:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4 mt-2">
                  <li>Pelanggaran Anda terhadap Syarat dan Ketentuan ini</li>
                  <li>Pelanggaran Anda terhadap hak kekayaan intelektual pihak ketiga</li>
                  <li>Penggunaan layanan yang melanggar hukum oleh Anda</li>
                </ul>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-3">
                  Klausul ini berlaku secara proporsional sesuai dengan ketentuan UU Perlindungan
                  Konsumen dan tidak mengurangi hak-hak Anda yang dilindungi oleh hukum yang berlaku.
                </p>
              </CardContent>
            </Card>

            {/* 11. Governing Law */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Scale className="h-6 w-6 text-gray-600" />
                  11. Hukum yang Berlaku & Penyelesaian Sengketa
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">
                  Syarat dan Ketentuan ini diatur oleh dan ditafsirkan sesuai dengan hukum
                  Republik Indonesia, khususnya:
                </p>
                <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                  <li>Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi</li>
                  <li>Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik (beserta perubahannya)</li>
                  <li>Undang-Undang Nomor 8 Tahun 1999 tentang Perlindungan Konsumen</li>
                  <li>Undang-Undang Nomor 28 Tahun 2014 tentang Hak Cipta</li>
                </ul>
                <p className="text-gray-700 dark:text-gray-300">
                  Setiap sengketa yang timbul dari atau berkaitan dengan Syarat dan Ketentuan ini
                  akan diselesaikan melalui <strong>musyawarah untuk mufakat</strong> terlebih dahulu.
                  Jika tidak tercapai kesepakatan dalam waktu 30 hari, para pihak dapat menempuh
                  mediasi melalui lembaga mediasi yang disepakati bersama. Apabila mediasi tidak
                  berhasil, sengketa akan diselesaikan melalui Pengadilan Negeri Bandung,
                  Jawa Barat, Indonesia.
                </p>
              </CardContent>
            </Card>

            {/* 12. Changes to Terms */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>12. Perubahan Syarat dan Ketentuan</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300">
                  Kami berhak untuk memperbarui Syarat dan Ketentuan ini dari waktu ke waktu.
                  Perubahan akan diposting di halaman ini dengan tanggal "Terakhir diperbarui" yang baru.
                  Untuk perubahan material yang berdampak signifikan pada hak atau kewajiban Anda,
                  kami akan memberikan notifikasi melalui email setidaknya <strong>30 hari</strong> sebelum
                  perubahan berlaku efektif. Penggunaan layanan yang berkelanjutan setelah perubahan
                  berlaku berarti Anda menyetujui Syarat dan Ketentuan yang baru.
                </p>
              </CardContent>
            </Card>

            {/* 13. Termination */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>13. Pemutusan Layanan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <h3 className="font-semibold text-lg mb-2">13.1 Pemutusan oleh Anda</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Anda dapat berhenti menggunakan layanan dan menghapus akun Anda kapan saja
                    melalui halaman Profile. Kami menyarankan Anda untuk mengekspor catatan
                    terlebih dahulu sebelum menghapus akun.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">13.2 Pemutusan oleh Kami</h3>
                  <p className="text-gray-700 dark:text-gray-300 mb-2">
                    Kami dapat menangguhkan atau menghentikan akses Anda ke layanan dalam situasi berikut:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4">
                    <li><strong>Dengan pemberitahuan segera:</strong> jika penggunaan Anda mengancam keamanan sistem, melanggar hukum, atau atas perintah otoritas hukum yang berwenang</li>
                    <li><strong>Dengan pemberitahuan 30 hari:</strong> jika Anda melanggar Syarat dan Ketentuan ini yang bukan bersifat mendesak</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">13.3 Penghentian Layanan Secara Permanen</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Jika kami memutuskan untuk menghentikan layanan Satset Note-taking secara permanen,
                    kami akan memberikan pemberitahuan minimal <strong>90 hari</strong> sebelumnya
                    melalui email dan menyediakan opsi bagi Anda untuk mengekspor seluruh data Anda.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 14. Violation Reporting */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Flag className="h-6 w-6 text-red-600" />
                  14. Pelaporan Pelanggaran
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <h3 className="font-semibold text-lg mb-2">14.1 Pelaporan Pelanggaran Hak Cipta</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Jika Anda percaya bahwa konten yang tersedia melalui layanan kami melanggar
                    hak cipta Anda, silakan kirimkan pemberitahuan tertulis ke email kami dengan informasi:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300 ml-4 mt-2">
                    <li>Identifikasi karya yang dilanggar hak ciptanya</li>
                    <li>Deskripsi materi yang diduga melanggar</li>
                    <li>Informasi kontak Anda yang lengkap</li>
                    <li>Pernyataan bahwa Anda memiliki itikad baik dan klaim tersebut akurat</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-2">14.2 Pelaporan Penyalahgunaan Layanan</h3>
                  <p className="text-gray-700 dark:text-gray-300">
                    Untuk melaporkan penyalahgunaan layanan lainnya, hubungi kami di{" "}
                    <a href="mailto:iwan@belajarcarabelajar.com" className="text-blue-600 hover:underline">
                      iwan@belajarcarabelajar.com
                    </a>
                    . Kami akan meninjau setiap laporan dan mengambil tindakan yang sesuai.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 15. Data Portability */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>15. Portabilitas Data</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300">
                  Sesuai dengan UU PDP Pasal 11 tentang hak portabilitas data, Anda berhak untuk
                  mengekspor seluruh catatan Anda dari Satset Note-taking. Fitur export tersedia
                  langsung di dalam aplikasi dan mendukung format teks. Anda dapat mengekspor
                  catatan Anda kapan saja tanpa perlu menghubungi kami.
                </p>
              </CardContent>
            </Card>

            {/* 16. Miscellaneous */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>16. Ketentuan Lain-lain</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <h3 className="font-semibold mb-1">16.1 Keseluruhan Perjanjian (<em>Entire Agreement</em>)</h3>
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    Syarat dan Ketentuan ini, bersama dengan{" "}
                    <a href="/privacy" className="text-blue-600 hover:underline">Kebijakan Privasi</a>,
                    merupakan keseluruhan perjanjian antara Anda dan Satset Note-taking
                    terkait penggunaan layanan.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">16.2 Keterpisahan (<em>Severability</em>)</h3>
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    Jika ada ketentuan dalam perjanjian ini yang dianggap tidak sah atau tidak dapat
                    dilaksanakan oleh pengadilan yang berwenang, ketentuan lainnya tetap berlaku penuh.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">16.3 Tidak Ada Pelepasan Hak (<em>No Waiver</em>)</h3>
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    Kegagalan kami untuk menegakkan hak atau ketentuan dalam perjanjian ini
                    tidak berarti kami melepaskan hak tersebut di masa mendatang.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">16.4 Cookie & Penyimpanan Lokal</h3>
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    Layanan ini menggunakan cookie esensial dan penyimpanan lokal browser
                    (<em>localStorage</em>) untuk autentikasi, kunci enkripsi, dan preferensi pengguna.
                    Informasi lengkap tersedia di bagian Kebijakan Cookie dalam{" "}
                    <a href="/privacy" className="text-blue-600 hover:underline">Kebijakan Privasi</a> kami.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Contact */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Hubungi Kami</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 mb-3">
                  Jika Anda memiliki pertanyaan tentang Syarat dan Ketentuan ini, silakan hubungi kami:
                </p>
                <div className="space-y-2 text-gray-700 dark:text-gray-300">
                  <p><strong>Penanggung Jawab:</strong> Iwan Kurniawan</p>
                  <p><strong>Email:</strong> <a href="mailto:iwan@belajarcarabelajar.com" className="text-blue-600 hover:underline">iwan@belajarcarabelajar.com</a></p>
                  <p><strong>Website:</strong> <a href="https://belajarcarabelajar.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">belajarcarabelajar.com</a></p>
                  <p><strong>Lokasi:</strong> Bandung, Jawa Barat, Indonesia</p>
                </div>
              </CardContent>
            </Card>

            {/* Acknowledgment */}
            <Card className="mb-6 border-2 border-blue-200 dark:border-blue-800">
              <CardContent className="pt-6">
                <p className="text-center text-gray-700 dark:text-gray-300">
                  Dengan menggunakan Satset Note-taking, Anda mengakui bahwa Anda telah membaca,
                  memahami, dan menyetujui untuk terikat dengan Syarat dan Ketentuan Layanan ini
                  beserta <a href="/privacy" className="text-blue-600 hover:underline">Kebijakan Privasi</a> kami.
                </p>
              </CardContent>
            </Card>

            {/* Navigation Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button onClick={() => navigate('/privacy')} variant="outline" size="lg">
                Lihat Kebijakan Privasi
              </Button>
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

export default Terms;
