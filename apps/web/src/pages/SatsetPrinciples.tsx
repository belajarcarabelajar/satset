/**
 * @file Satset design principles page.
 *
 * @route /satset-principles
 * @access Public
 * @exports SatsetPrinciples — Default page component describing the five core Satset principles.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Zap, Target, Brain, ArrowLeft, Shield, RefreshCw } from "lucide-react";
import { Link } from "react-router";
import { Helmet } from "react-helmet-async";
import { securityClaims } from "@/content/securityClaims";

/**
 * Satset design principles page component.
 *
 * Describes the five core Satset principles: Velocity, Simplicity,
 * Intelligence, Security, and Interoperability. Explains how each principle
 * shapes product decisions and the user experience.
 *
 * @route /satset-principles
 * @returns The SatsetPrinciples page UI.
 */
const SatsetPrinciples = () => {
  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/satset-principles`;
  const title = "Prinsip Satset - Filosofi Produktivitas yang Mengutamakan Kecepatan dan Keamanan";
  const description = "Pelajari filosofi Satset: Velocity, Simplicity, Intelligence, Security, dan Interoperability. Satset adalah filosofi produktivitas dengan enkripsi AES-GCM 256-bit untuk judul dan isi catatan, serta integrasi Obsidian Sync.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />

        {/* Open Graph */}
        <meta property="og:type" content="article" />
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

        {/* Structured Data - Article Schema */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": title,
            "description": description,
            "image": imageUrl,
            "datePublished": "2025-06-01T00:00:00+07:00",
            "dateModified": "2026-02-17T00:00:00+07:00",
            "author": {
              "@type": "Person",
              "name": "Iwan Kurniawan",
              "url": "https://belajarcarabelajar.com"
            },
            "publisher": {
              "@type": "Organization",
              "name": "Satset Note-taking",
              "logo": {
                "@type": "ImageObject",
                "url": "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/uploads/1763461837579-1f4dd.png"
              }
            },
            "mainEntityOfPage": {
              "@type": "WebPage",
              "@id": pageUrl
            }
          })}
        </script>
      </Helmet>
      <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
        {/* Header */}
        <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xs border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-6">
              <div className="flex items-center space-x-2">
                <FileText className="h-8 w-8 text-blue-600" />
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                  Prinsip Satset Note-taking
                </h1>
              </div>
              <Link to="/">
                <Button variant="outline">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Kembali
                </Button>
              </Link>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-6">
              Filosofi <span className="text-blue-600">Satset</span>
            </h2>
            <p className="text-xl text-gray-600 dark:text-gray-300 max-w-3xl mx-auto">
              Satset bukan sekadar aplikasi pencatat biasa. Ini adalah filosofi produktivitas yang mengutamakan
              kecepatan, kesederhanaan, enkripsi end-to-end untuk judul dan isi catatan, kecerdasan AI, dan keterbukaan
              melalui integrasi Obsidian Sync.
            </p>
          </div>

          {/* Core Principles */}
          <div className="space-y-8 mb-16">
            <Card className="border-2 border-blue-200 dark:border-blue-800">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <Zap className="h-12 w-12 text-blue-600" />
                  <div>
                    <CardTitle className="text-2xl">Prinsip Velocity</CardTitle>
                    <CardDescription className="text-base">
                      Tangkap ide secepat kilat, tanpa hambatan
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  Ide datang seperti kilat—dan hilang dengan kecepatan yang sama. Satset dirancang agar Anda bisa
                  menangkap setiap pemikiran dalam hitungan detik: tanpa loading yang lama, tanpa langkah-langkah
                  berbelit, dan tanpa interface yang menghalangi. Setiap tindakan memberikan respons instan—mencari
                  catatan langsung muncul, menulis ide baru langsung tersimpan. Kecepatan bukan fitur tambahan,
                  melainkan fondasi dari seluruh pengalaman Satset.
                </p>
              </CardContent>
            </Card>

            <Card className="border-2 border-green-200 dark:border-green-800">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <Target className="h-12 w-12 text-green-600" />
                  <div>
                    <CardTitle className="text-2xl">Prinsip Simplicity</CardTitle>
                    <CardDescription className="text-base">
                      Kesederhanaan yang memberdayakan, bukan membatasi
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  Kompleksitas adalah musuh kreativitas. Satset menghilangkan semua elemen yang tidak perlu,
                  meninggalkan hanya yang esensial: kemampuan untuk menulis, mengorganisir, dan menemukan catatan
                  Anda dengan cepat. Interface yang bersih berarti pikiran yang fokus—Anda berinteraksi dengan
                  ide, bukan dengan tombol-tombol.
                </p>
              </CardContent>
            </Card>

            <Card className="border-2 border-orange-200 dark:border-orange-800">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <Brain className="h-12 w-12 text-orange-600" />
                  <div>
                    <CardTitle className="text-2xl">Prinsip Intelligence</CardTitle>
                    <CardDescription className="text-base">
                      AI yang membantu di belakang layar
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  Teknologi AI terintegrasi untuk membantu Anda fokus pada konten, bukan metadata. Fitur seperti
                  auto-generated title dan smart labeling bekerja di background sehingga Anda bisa tetap berada
                  dalam flow kreatif. Kami terus mengembangkan kemampuan AI ini—fitur-fitur baru akan hadir
                  seiring perkembangan aplikasi.
                </p>
              </CardContent>
            </Card>

            <Card className="border-2 border-red-200 dark:border-red-800">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <Shield className="h-12 w-12 text-red-600" />
                  <div>
                    <CardTitle className="text-2xl">Prinsip Security</CardTitle>
                    <CardDescription className="text-base">
                      Privasi dengan End-to-End Encryption untuk judul dan isi catatan
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  {securityClaims.summary} {securityClaims.notEncrypted} Batasannya (fitur AI, impor Telegram,
                  dan hilangnya passphrase serta kunci pemulihan) dijelaskan di{" "}
                  <Link to="/terms" className="text-blue-600 hover:underline">Syarat &amp; Ketentuan bagian 5</Link>.
                </p>
              </CardContent>
            </Card>

            <Card className="border-2 border-teal-200 dark:border-teal-800">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <RefreshCw className="h-12 w-12 text-teal-600" />
                  <div>
                    <CardTitle className="text-2xl">Prinsip Interoperability</CardTitle>
                    <CardDescription className="text-base">
                      Catatan Anda, di ekosistem Anda—termasuk Obsidian
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  Satset tidak mengunci data Anda. Dengan integrasi Obsidian Sync bawaan, catatan Anda
                  otomatis tersinkronisasi ke vault Obsidian sebagai file Markdown standar—siap diolah dengan
                  plugin, graph view, atau workflow apapun yang Anda suka. Catatan yang disinkronkan didekripsi
                  di perangkat Anda sebelum disimpan ke vault, sehingga tetap dalam kendali Anda sepenuhnya.
                  Disarankan menggunakan Full Disk Encryption (BitLocker/FileVault) untuk melindungi file lokal.
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Implementation Philosophy */}
          <div className="bg-white/60 dark:bg-gray-800/60 rounded-2xl p-8 mb-16">
            <h3 className="text-3xl font-bold text-gray-900 dark:text-white mb-6 text-center">
              Satset dalam Praktik
            </h3>
            <div className="grid md:grid-cols-2 gap-8">
              <div>
                <h4 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                  🚫 Cara Lama
                </h4>
                <ul className="space-y-2 text-gray-700 dark:text-gray-300">
                  <li>• 3 klik untuk membuat catatan baru</li>
                  <li>• Harus beri judul sebelum mulai menulis</li>
                  <li>• Manual sorting dan labeling</li>
                  <li>• Catatan terkunci di satu platform</li>
                  <li>• Khawatir server bisa membaca data Anda</li>
                  <li>• Export manual untuk backup</li>
                </ul>
              </div>
              <div>
                <h4 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                  ✅ Cara Satset
                </h4>
                <ul className="space-y-2 text-gray-700 dark:text-gray-300">
                  <li>• Langsung tulis, catatan langsung ada</li>
                  <li>• AI bantu generate judul otomatis</li>
                  <li>• Keyboard shortcut untuk semua aksi</li>
                  <li>• Sync ke Obsidian sebagai Markdown standar</li>
                  <li>• E2EE untuk judul dan isi catatan: server hanya menyimpan ciphertext keduanya</li>
                  <li>• Auto-save &amp; cloud sync terenkripsi</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Call to Action */}
          <div className="text-center">
            <h3 className="text-3xl font-bold text-gray-900 dark:text-white mb-6">
              Siap Merasakan Perbedaannya?
            </h3>
            <p className="text-xl text-gray-600 dark:text-gray-300 mb-8">
              Satset bukan hanya tentang mencatat—ini tentang mengubah cara Anda berpikir dan bekerja.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/auth">
                <Button size="lg" className="w-full sm:w-auto">
                  Mulai Satset Sekarang
                </Button>
              </Link>
              <Link to="/">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Kembali ke Beranda
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
};

export default SatsetPrinciples;
