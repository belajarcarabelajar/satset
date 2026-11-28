/**
 * @file Security architecture documentation page.
 *
 * @route /security
 * @access Public
 * @exports Security — Default page component with a technical deep-dive into the encryption model, key derivation, and security practices.
 * @see src/lib/encryption.ts for the AES-GCM + PBKDF2 implementation.
 * @see ReportSecurity.tsx for the vulnerability reporting page.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import { BackToTop } from "@/components/ui/back-to-top";
import { ArrowLeft, Shield, Lock, CheckCircle, Info, Code, Server, Eye, Database, FileKey, Key, AlertTriangle } from "lucide-react";
import { securityClaims, SECURITY_LIMIT_TOPICS } from "@/content/securityClaims";

/**
 * Security architecture documentation page component.
 *
 * Provides a public technical explanation of Satset's client-side encryption
 * model (AES-GCM 256-bit + PBKDF2), zero-knowledge architecture, key
 * derivation process, and known security limitations. Helps users make an
 * informed trust decision before storing sensitive notes.
 *
 * @route /security
 * @returns The Security page UI.
 */
const Security = () => {
  const navigate = useNavigate();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/security`;
  const title = "Security Deep Dive - Satset Note-taking";
  const description = "Penjelasan teknis mendalam tentang implementasi Client-Side Encryption (AES-GCM + PBKDF2), arsitektur keamanan, dan transparansi limitasi di Satset Note-taking.";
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

        {/* Structured Data - FAQPage */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "name": title,
            "description": description,
            "url": pageUrl,
            "mainEntity": [
              {
                "@type": "Question",
                "name": "Apakah Satset Note-taking menggunakan End-to-End Encryption?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": `Ya, untuk judul dan isi catatan. ${securityClaims.summary} ${securityClaims.notEncrypted}`
                }
              },
              {
                "@type": "Question",
                "name": "Apakah kode sumber terbuka (open source)?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Project ini dikembangkan di GitHub. Check repository untuk detail implementasi encryption di src/lib/e2ee/keys.ts."
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana jika saya lupa password?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": `Anda bisa reset password login via email. Password login tidak dipakai untuk enkripsi, jadi catatan tetap dibuka dengan passphrase enkripsi atau kunci pemulihan. ${securityClaims.limits.lostKeys}`
                }
              },
              {
                "@type": "Question",
                "name": "Bagaimana dengan AI features? Apakah tetap private?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Saat Anda gunakan AI generate (title/label), konten catatan di-decrypt di browser lalu dikirim ke Anthropic (Claude) untuk diproses. Ini OPSIONAL dan membutuhkan tindakan eksplisit dari Anda. Fitur foto ke teks mengirim foto yang Anda pilih ke Anthropic dengan persetujuan terpisah, dan Satset tidak menyimpan foto itu."
                }
              },
              {
                "@type": "Question",
                "name": "Apakah Satset Note-taking pernah di-audit security?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Belum ada audit pihak ketiga formal. Project ini open to security researchers. Report vulnerabilities ke: iwan@belajarcarabelajar.com"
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
                  <Shield className="h-8 w-8 text-green-600" />
                  Security Deep Dive
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Penjelasan teknis tentang keamanan Satset Note-taking
                </p>
              </div>
            </div>

            {/* Security Overview */}
            <Card className="mb-6 border-2 border-green-200 dark:border-green-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-6 w-6 text-green-600" />
                  Enkripsi Client-Side
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-gray-700 dark:text-gray-300 text-lg">
                  <strong>Satset Note-taking mengenkripsi judul dan isi catatan di browser Anda</strong> sebelum dikirim ke server.
                  Data yang tersimpan di database adalah ciphertext yang tidak bisa dibaca langsung.
                </p>
                <div className="grid md:grid-cols-3 gap-4 mt-4">
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-sm">AES-GCM 256-bit</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Authenticated encryption standard</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-sm">PBKDF2 600K Iterasi</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Key derivation sesuai standar OWASP</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-sm">Non-Extractable Keys</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Key disimpan di perangkat dan tidak bisa diekspor</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Transparency Notice */}
            <Card className="mb-6 border-2 border-blue-200 dark:border-blue-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Info className="h-6 w-6 text-blue-600" />
                  Transparansi: Yang Dilindungi dan Batasannya
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-gray-700 dark:text-gray-300">{securityClaims.summary}</p>
                <p className="text-gray-700 dark:text-gray-300">{securityClaims.notEncrypted}</p>
                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg">
                  <p className="text-sm font-semibold text-blue-700 dark:text-blue-300 mb-2">Batasan yang perlu Anda ketahui:</p>
                  <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-2">
                    {SECURITY_LIMIT_TOPICS.map((topic) => (
                      <li key={topic}>{securityClaims.limits[topic]}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* E2EE Architecture */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Code className="h-6 w-6 text-blue-600" />
                  Arsitektur Enkripsi
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="font-semibold text-lg mb-3">1. Key Derivation (PBKDF2)</h3>
                  <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded-lg space-y-2">
                    <p className="text-sm text-gray-700 dark:text-gray-300">
                      <strong>Proses:</strong>
                    </p>
                    <ol className="list-decimal list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4">
                      <li>Anda membuat passphrase enkripsi (minimal 12 karakter), terpisah dari password login</li>
                      <li>Perangkat membuat kunci data (DEK) acak AES-GCM 256-bit untuk akun Anda</li>
                      <li>PBKDF2-SHA256 dengan 600.000 iterasi menurunkan kunci pembungkus (KEK) dari passphrase dan salt acak</li>
                      <li>DEK dibungkus oleh KEK passphrase dan oleh kunci pemulihan (HKDF-SHA256 dari 32 byte acak); server hanya menyimpan bungkusannya</li>
                      <li>DEK yang sudah dibuka bersifat <strong>non-extractable</strong> dan disimpan di IndexedDB perangkat Anda</li>
                    </ol>
                    <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded text-xs font-mono">
                      <code>
                        {"// src/lib/e2ee/keys.ts (simplified)"}<br />
                        {"const kek = await kekFromPassphrase(passphrase, salt); // PBKDF2-SHA256, 600.000 iterasi"}<br />
                        {"const dek = await unwrapDek(wrappedDek, kek); // non-extractable"}<br />
                        {"const title = await encryptV3(plainTitle, dek, keyId);"}<br />
                        {"const content = await encryptV3(plainContent, dek, keyId);"}
                      </code>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-3">2. Encryption Process (Write)</h3>
                  <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded-lg">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 1</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">User menulis catatan di editor</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 2</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Plaintext → AES-GCM encryption dengan non-extractable key dari memori</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 3</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Generate unique IV (96-bit random) untuk setiap operasi enkripsi</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 4</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">{"Output format: v3|keyId|iv|ciphertext (iv dan ciphertext base64), judul dan isi dengan IV berbeda"}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 5</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Ciphertext dikirim ke database Cloudflare D1 via HTTPS</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-3">3. Decryption Process (Read)</h3>
                  <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded-lg">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 1</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Fetch ciphertext dari server (format: v3|keyId|iv|ciphertext)</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 2</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Parse prefix versi → v3 dibuka dengan DEK di perangkat; v1/v2 dengan kunci lama hanya sampai migrasi selesai</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 3</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Decrypt ciphertext menggunakan key + IV dari ciphertext</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="bg-white dark:bg-gray-700">Step 4</Badge>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Tampilkan plaintext di editor (hanya di client-side)</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-lg mb-3">4. Key Versioning & Migration</h3>
                  <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded-lg space-y-2">
                    <p className="text-sm text-gray-700 dark:text-gray-300">
                      Satset menggunakan sistem <strong>keyring</strong> untuk mendukung migrasi kriptografi:
                    </p>
                    <div className="grid md:grid-cols-2 gap-3 mt-2">
                      <div className="bg-white dark:bg-gray-700 p-3 rounded">
                        <p className="text-sm font-semibold">V1 dan V2 (Legacy)</p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">Kunci dari identitas akun (PBKDF2 100.000 dan 600.000 iterasi), hanya untuk membuka catatan lama saat migrasi</p>
                      </div>
                      <div className="bg-white dark:bg-gray-700 p-3 rounded border-2 border-green-300 dark:border-green-700">
                        <p className="text-sm font-semibold">V3 (Current)</p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">DEK acak per pengguna, dibungkus oleh passphrase enkripsi dan kunci pemulihan</p>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
                      Catatan V1 dan V2 dienkripsi ulang ke V3 di perangkat Anda saat login berikutnya.
                      {" "}{securityClaims.limits.legacyUsers}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Architecture Diagram */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="h-6 w-6 text-purple-600" />
                  Diagram Arsitektur Data Flow
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 sm:p-6">
                <div className="bg-gray-100 dark:bg-gray-800 p-4 sm:p-6 rounded-lg overflow-x-auto">
                  <div className="space-y-6">
                    {/* Client Side */}
                    <div className="border-2 border-green-500 rounded-lg p-4">
                      <h4 className="font-bold text-green-600 mb-3 flex items-center gap-2">
                        <Eye className="h-5 w-5" />
                        CLIENT SIDE (Your Browser)
                      </h4>
                      <div className="space-y-2 text-sm">
                        <div className="bg-white dark:bg-gray-700 p-3 rounded">
                          <p className="font-semibold">{"📝 Plaintext Note"}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400">{"\"This is my secret note\""}</p>
                        </div>
                        <div className="flex justify-center">
                          <div className="text-2xl">{"⬇️"}</div>
                        </div>
                        <div className="bg-white dark:bg-gray-700 p-3 rounded">
                          <p className="font-semibold">{"🔑 DEK (non-extractable, IndexedDB perangkat)"}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400">Dibuka dengan kunci dari passphrase enkripsi (PBKDF2-SHA256, 600.000 iterasi)</p>
                        </div>
                        <div className="flex justify-center">
                          <div className="text-2xl">{"⬇️"}</div>
                        </div>
                        <div className="bg-white dark:bg-gray-700 p-3 rounded">
                          <p className="font-semibold">{"🔒 AES-GCM Encryption + Unique IV"}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400 font-mono">
                            {"\"v3|keyId|base64iv|base64ciphertext\""}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* HTTPS Transfer */}
                    <div className="text-center">
                      <div className="inline-block bg-blue-100 dark:bg-blue-900/30 px-4 py-2 rounded">
                        <p className="text-sm font-semibold text-blue-600">{"🔐 HTTPS Transfer (TLS 1.3)"}</p>
                      </div>
                    </div>

                    {/* Server Side */}
                    <div className="border-2 border-orange-500 rounded-lg p-4">
                      <h4 className="font-bold text-orange-600 mb-3 flex items-center gap-2">
                        <Database className="h-5 w-5" />
                        SERVER SIDE (Cloudflare D1)
                      </h4>
                      <div className="space-y-2 text-sm">
                        <div className="bg-white dark:bg-gray-700 p-3 rounded">
                          <p className="font-semibold">{"💾 Stored Data"}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400 font-mono">
                            Ciphertext judul dan isi + IV + DEK terbungkus + salt
                          </p>
                        </div>
                        <div className="bg-orange-50 dark:bg-orange-900/20 p-3 rounded border border-orange-300 dark:border-orange-700">
                          <p className="font-semibold text-orange-600">{"⚠️ YANG TETAP TERLIHAT SERVER"}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400">
                            Server tidak pernah menerima passphrase, kunci pemulihan, atau DEK yang terbuka. {securityClaims.notEncrypted}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Security Features */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileKey className="h-6 w-6 text-orange-600" />
                  Lapisan Keamanan Tambahan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="border rounded-lg p-4">
                    <h4 className="font-semibold mb-2 flex items-center gap-2">
                      <Lock className="h-4 w-4 text-blue-600" />
                      HTTPS/TLS 1.3
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Semua komunikasi client-server dienkripsi dengan TLS.
                      Double encryption: client-side AES-GCM + transport TLS.
                    </p>
                  </div>
                  <div className="border rounded-lg p-4">
                    <h4 className="font-semibold mb-2 flex items-center gap-2">
                      <Key className="h-4 w-4 text-green-600" />
                      Non-Extractable CryptoKey
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Encryption key dibuat dengan <code className="text-xs bg-gray-100 dark:bg-gray-700 px-1 rounded">extractable: false</code>.
                      Bahkan JavaScript di halaman yang sama tidak bisa mengekspor raw key bytes.
                    </p>
                  </div>
                  <div className="border rounded-lg p-4">
                    <h4 className="font-semibold mb-2 flex items-center gap-2">
                      <Shield className="h-4 w-4 text-purple-600" />
                      Kebijakan Akses di Server
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Semua akses database lewat gateway Pages Functions yang menolak secara default: tabel tanpa kebijakan di server ditolak, dan user hanya bisa mengakses data miliknya sendiri atau data tim tempat ia bergabung.
                    </p>
                  </div>
                  <div className="border rounded-lg p-4">
                    <h4 className="font-semibold mb-2 flex items-center gap-2">
                      <Database className="h-4 w-4 text-red-600" />
                      Penyimpanan Kunci di Perangkat
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      DEK disimpan di IndexedDB perangkat sebagai CryptoKey yang tidak bisa diekspor, jadi tetap ada setelah tab atau browser ditutup.
                      Selama aplikasi terbuka dan kunci aktif, catatan yang sudah didekripsi disimpan sementara di sessionStorage; cache itu dikosongkan saat logout.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* What Encryption Protects Against */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle className="h-6 w-6 text-green-600" />
                  Enkripsi Melindungi Anda Dari:
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Database Breach (Casual)</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Jika database dump bocor, penyerang hanya mendapat ciphertext tanpa cara langsung untuk mendekripsi
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Network Eavesdropping</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Data sudah terenkripsi AES-GCM sebelum melewati jaringan, ditambah lapisan TLS 1.3
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">SQL Injection</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Serangan SQL injection hanya menghasilkan ciphertext yang tidak berguna tanpa key
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">XSS Key Theft</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Key bersifat non-extractable — serangan XSS tidak bisa mengekspor raw key bytes via crypto.subtle.exportKey()
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Casual Hosting Provider Access</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Staff hosting yang membuka database hanya melihat ciphertext dan kunci terbungkus
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* What Encryption Does NOT Protect */}
            <Card className="mb-6 border-2 border-yellow-200 dark:border-yellow-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-6 w-6 text-yellow-600" />
                  Batasan — Apa yang TIDAK Dilindungi:
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
                    <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Determined Insider Attack</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Akses database saja hanya memperlihatkan ciphertext dan kunci terbungkus. Namun, pihak yang bisa mengubah
                        kode aplikasi web yang dimuat browser Anda bisa menyisipkan kode untuk membaca passphrase atau catatan yang sedang terbuka.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
                    <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Local Device Compromise</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Jika device Anda terkena malware/keylogger, enkripsi tidak melindungi karena malware bisa membaca plaintext langsung dari DOM/memori browser
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
                    <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Physical Access Attack</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Jika orang lain akses device Anda saat logged in, mereka bisa baca notes (DEK tersimpan di perangkat)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
                    <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Metadata Leakage</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Server mengetahui: jumlah notes, ukuran ciphertext (perkiraan panjang plaintext), label, status pin, waktu create/update, dan user identity. Judul dan isi catatan tetap terenkripsi.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
                    <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">AI Features Exposure</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {securityClaims.limits.ai} Fitur ini opsional dan membutuhkan tindakan eksplisit dari Anda.
                        {" "}{securityClaims.limits.aiPhoto}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Best Practices */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-6 w-6 text-blue-600" />
                  Best Practices untuk Keamanan Maksimal
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold mb-2">1. Password & Account Security</h4>
                    <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4">
                      <li>Gunakan password unik & kuat (min 16 karakter)</li>
                      <li>Enable 2FA di email Anda (recovery method)</li>
                      <li>Gunakan password manager (Bitwarden, 1Password)</li>
                      <li>Jangan reuse password dari situs lain</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">2. Device & Browser Security</h4>
                    <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4">
                      <li>Selalu lock device Anda saat tidak digunakan</li>
                      <li>Logout dari shared/public computers</li>
                      <li>Update browser & OS ke versi terbaru</li>
                      <li>Gunakan antivirus/anti-malware yang bagus</li>
                      <li>Jangan install browser extensions yang mencurigakan</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">3. Data Backup & Recovery</h4>
                    <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4">
                      <li>Export backup notes secara berkala (weekly/monthly)</li>
                      <li>Simpan backup di tempat aman (encrypted cloud storage)</li>
                      <li>Test restore backup sesekali</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">4. Passphrase Enkripsi &amp; Kunci Pemulihan</h4>
                    <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4">
                      <li>Gunakan passphrase enkripsi yang berbeda dari password login</li>
                      <li>Simpan kunci pemulihan di tempat aman, misalnya password manager</li>
                      <li>{securityClaims.limits.lostKeys}</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">5. Operational Security (OpSec)</h4>
                    <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4">
                      <li>Jangan screenshot notes yang sensitive</li>
                      <li>Hindari copy-paste ke platform tidak aman</li>
                      <li>Pertimbangkan risiko sebelum menggunakan fitur AI pada catatan sensitif</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Technical Specs */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Spesifikasi Teknis</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Encryption Algorithm</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">AES-GCM (Galois/Counter Mode)</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Key Size</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">256-bit (32 bytes)</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Key Derivation</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">PBKDF2-SHA256, 600.000 iterasi (passphrase); HKDF-SHA256 (kunci pemulihan 32 byte acak)</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Key Material (Passphrase)</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Passphrase enkripsi pilihan Anda, minimal 12 karakter, tidak pernah dikirim ke server</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Salt</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Random, stored per-user with the wrapped key</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">IV (Initialization Vector)</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">96-bit random, unique per encryption</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Key Storage</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">IndexedDB perangkat, non-extractable CryptoKey</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Ciphertext Format</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">{"v3|keyId|iv|ciphertext (base64)"}</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Transport Security</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">HTTPS with TLS 1.3</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Authentication</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">JWT HS256 dari Pages Functions, berlaku 30 hari</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Database Security</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Gateway /api/db dengan kebijakan per tabel, tolak secara default</p>
                    </div>
                    <div className="border rounded p-3">
                      <p className="text-sm font-semibold">Key Rotation</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">Ganti passphrase membungkus ulang DEK tanpa mengenkripsi ulang catatan</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* FAQ */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Security FAQ</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="font-semibold mb-1">Q: Apakah ini End-to-End Encryption (E2EE)?</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    A: Ya, untuk judul dan isi catatan. {securityClaims.summary} Batasannya ada di bagian
                    Transparansi di atas dan di Syarat &amp; Ketentuan bagian 5.
                  </p>
                </div>
                <div>
                  <p className="font-semibold mb-1">Q: Apakah kode sumber terbuka?</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    A: Project ini dikembangkan di GitHub. Implementasi encryption bisa dilihat di
                    {" "}<code className="text-xs bg-gray-100 dark:bg-gray-700 px-1 rounded">src/lib/e2ee/keys.ts</code>,
                    {" "}<code className="text-xs bg-gray-100 dark:bg-gray-700 px-1 rounded">src/lib/encryption.ts</code> (format lama), dan
                    {" "}<code className="text-xs bg-gray-100 dark:bg-gray-700 px-1 rounded">src/hooks/useEncryption.ts</code>.
                  </p>
                </div>
                <div>
                  <p className="font-semibold mb-1">Q: Bagaimana jika saya lupa password?</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    A: Anda bisa reset password login via email. Password login <strong>tidak dipakai untuk enkripsi</strong>,
                    jadi catatan tetap dibuka dengan passphrase enkripsi atau kunci pemulihan.
                    {" "}{securityClaims.limits.lostKeys}
                  </p>
                </div>
                <div>
                  <p className="font-semibold mb-1">Q: Apakah data saya aman dari Cloudflare/hosting provider?</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    A: Ya, untuk judul dan isi catatan. Database hanya menyimpan ciphertext dan dua salinan kunci data (DEK) yang terbungkus:
                    satu dengan passphrase enkripsi (PBKDF2-SHA256, 600.000 iterasi) dan satu dengan kunci pemulihan. Passphrase, kunci pemulihan, dan DEK tidak pernah dikirim ke server, jadi akses database ditambah kode sumber tidak cukup untuk membuka catatan.
                    Tanpa passphrase dan kunci pemulihan, catatan tidak bisa dipulihkan oleh siapa pun, termasuk kami. Batasannya: pihak yang bisa mengubah kode aplikasi web yang dimuat browser Anda tetap bisa membaca passphrase atau catatan yang sedang terbuka.
                  </p>
                </div>
                <div>
                  <p className="font-semibold mb-1">Q: Bagaimana dengan AI features? Apakah tetap private?</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    A: Saat Anda gunakan AI generate (title/label), konten di-decrypt di browser lalu dikirim ke Anthropic (Claude).
                    Ini OPSIONAL — Anda harus secara eksplisit menekan tombol AI. Jangan gunakan fitur ini untuk catatan
                    yang sangat sensitif.
                    Fitur foto ke teks mengirim foto yang Anda pilih ke Anthropic dengan persetujuan terpisah, dan Satset tidak menyimpan foto itu.
                  </p>
                </div>
                <div>
                  <p className="font-semibold mb-1">Q: Apakah Satset pernah di-audit security?</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    A: Belum ada audit pihak ketiga formal. Project ini terbuka untuk security researchers.
                    Report vulnerabilities ke: iwan@belajarcarabelajar.com
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Contact & Links */}
            <Card className="mb-6 border-2 border-blue-200 dark:border-blue-800">
              <CardContent className="pt-6">
                <p className="text-center text-gray-700 dark:text-gray-300 mb-4">
                  Punya pertanyaan security atau menemukan vulnerability?
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <Button variant="outline" onClick={() => navigate('/privacy')}>
                    Privacy Policy
                  </Button>
                  <Button variant="outline" onClick={() => navigate('/help')}>
                    Help Center
                  </Button>
                  <Button variant="outline" onClick={() => navigate('/report-security')}>
                    Report Security Issue
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Back Button */}
            <div className="flex justify-center">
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

export default Security;
