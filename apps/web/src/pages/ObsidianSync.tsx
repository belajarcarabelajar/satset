/**
 * @file Obsidian vault sync management page.
 *
 * @route /app/obsidian-sync
 * @access Protected — requires authentication.
 * @exports ObsidianSync — Default page component for setting up and managing Obsidian bidirectional sync.
 * @see satset-obsidian-sync/ git submodule for the companion Obsidian plugin.
 * @see supabase/functions/sync-notes/ for the Edge Function that handles sync events.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Helmet } from "react-helmet-async";
import {
    ArrowLeft,
    Download,
    Shield,
    RefreshCw,
    WifiOff,
    Settings,
    CheckCircle2,
    ExternalLink,
    Lock,
    ArrowRight,
    BookOpen,
    HelpCircle,
    Plug,
    Clock,
} from "lucide-react";
import { Link, useNavigate } from "react-router";

const GITHUB_RELEASES_URL = "https://github.com/belajarcarabelajar/satset-obsidian-sync/releases/latest";
const GITHUB_REPO_URL = "https://github.com/belajarcarabelajar/satset-obsidian-sync";

/**
 * Obsidian sync management page component.
 *
 * Guides the user through installing the companion Obsidian plugin, configuring
 * the sync API key, and verifying bidirectional synchronisation between their
 * Satset notes and a local Obsidian vault. Links to the GitHub releases page
 * for plugin downloads.
 *
 * @route /app/obsidian-sync
 * @returns The ObsidianSync page UI.
 */
const ObsidianSync = () => {
    const navigate = useNavigate();

    const siteUrl = "https://satset.belajarcarabelajar.com";
    const pageUrl = `${siteUrl}/app/obsidian-sync`;
    const title = "Satset Sync for Obsidian - Satset Note-taking";
    const description = "Sinkronkan catatan Satset ke vault Obsidian Anda. Catatan yang disinkronkan disimpan sebagai teks biasa di vault, dan Obsidian Sync belum mendukung enkripsi berbasis passphrase. Panduan instalasi lengkap dan dokumentasi.";
    const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

    return (
        <>
            <Helmet>
                <title>{title}</title>
                <meta name="description" content={description} />
                <link rel="canonical" href={pageUrl} />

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
                        "isPartOf": {
                            "@type": "WebSite",
                            "name": "Satset Note-taking",
                            "url": siteUrl
                        },
                        "about": {
                            "@type": "SoftwareApplication",
                            "name": "Satset Sync for Obsidian",
                            "applicationCategory": "BrowserPlugin",
                            "operatingSystem": "Windows, macOS, Linux, iOS, Android",
                            "downloadUrl": "https://github.com/belajarcarabelajar/satset-obsidian-sync/releases/latest",
                            "offers": {
                                "@type": "Offer",
                                "price": "0",
                                "priceCurrency": "USD"
                            }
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

                        {/* Back Button */}
                        <div className="flex items-center gap-4 mb-8">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate(-1)}
                                className="h-10 w-10"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                            <div>
                                <h1 className="text-3xl font-bold">Satset Sync for Obsidian</h1>
                                <p className="text-gray-600 dark:text-gray-400">
                                    Panduan lengkap integrasi &amp; instalasi
                                </p>
                            </div>
                        </div>

                        {/* === HERO SECTION === */}
                        <Card className="mb-8 border-violet-200 dark:border-violet-800 overflow-hidden">
                            <div className="bg-linear-to-br from-violet-600 via-purple-600 to-indigo-700 p-8 md:p-12 text-white">
                                <Badge className="bg-white/20 text-white border-white/30 mb-4">
                                    <Clock className="h-3 w-3 mr-1" />
                                    Community Plugin — Dalam Proses Review
                                </Badge>
                                <h2 className="text-3xl md:text-4xl font-bold mb-3 leading-tight">
                                    Catatan Satset Anda,<br />Kini Tersimpan Lokal di Obsidian.
                                </h2>
                                <p className="text-lg text-white/80 mb-6 max-w-2xl">
                                    Sinkronkan seluruh catatan Anda dari Satset ke vault Obsidian secara otomatis,
                                    sebagai file Markdown yang bisa Anda baca kapan saja.
                                </p>
                                <div className="flex flex-wrap gap-3">
                                    <Button
                                        size="lg"
                                        className="bg-white text-violet-700 hover:bg-white/90 font-semibold"
                                        asChild
                                    >
                                        <a href={GITHUB_RELEASES_URL} target="_blank" rel="noopener noreferrer">
                                            <Download className="h-5 w-5 mr-2" />
                                            Download Plugin
                                        </a>
                                    </Button>
                                    <Button
                                        size="lg"
                                        className="bg-white/15 text-white border border-white/60 hover:bg-white/25 font-semibold"
                                        onClick={() => {
                                            document.getElementById("installation-guide")?.scrollIntoView({ behavior: "smooth" });
                                        }}
                                    >
                                        <BookOpen className="h-5 w-5 mr-2" />
                                        Panduan Instalasi
                                    </Button>
                                </div>
                            </div>
                        </Card>

                        {/* === FEATURE HIGHLIGHTS === */}
                        <div className="grid md:grid-cols-3 gap-4 mb-8">
                            <Card className="text-center p-6">
                                <Shield className="h-10 w-10 mx-auto mb-3 text-violet-600" />
                                <h3 className="font-semibold mb-1">Teks Biasa di Vault</h3>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                    Catatan yang disinkronkan ke Obsidian disimpan sebagai teks biasa di vault. Obsidian Sync belum mendukung enkripsi berbasis passphrase.
                                </p>
                            </Card>
                            <Card className="text-center p-6">
                                <RefreshCw className="h-10 w-10 mx-auto mb-3 text-blue-600" />
                                <h3 className="font-semibold mb-1">Sinkronisasi Satu Arah</h3>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                    Catatan mengalir dari Satset → Obsidian. Aman dari konflik — catatan Obsidian Anda tidak akan tertimpa.
                                </p>
                            </Card>
                            <Card className="text-center p-6">
                                <WifiOff className="h-10 w-10 mx-auto mb-3 text-green-600" />
                                <h3 className="font-semibold mb-1">Akses Offline</h3>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                    Setelah sync, catatan tersimpan sebagai file Markdown lokal. Baca kapan saja, tanpa perlu internet.
                                </p>
                            </Card>
                        </div>

                        {/* === CARA KERJA === */}
                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Plug className="h-5 w-5 text-violet-600" />
                                    Bagaimana Cara Kerjanya?
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    <div className="flex gap-4 items-start">
                                        <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">1</div>
                                        <div>
                                            <h4 className="font-semibold">Anda menulis catatan di Satset</h4>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">Catatan dienkripsi secara otomatis sebelum disimpan ke server. Judul dan isi catatan dienkripsi dengan kunci yang dibuka oleh passphrase enkripsi Anda.</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-4 items-start">
                                        <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">2</div>
                                        <div>
                                            <h4 className="font-semibold">Plugin Satset Sync mengambil data</h4>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">Plugin melakukan autentikasi ke Satset menggunakan email dan password Anda, lalu mengunduh catatan yang terenkripsi.</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-4 items-start">
                                        <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">3</div>
                                        <div>
                                            <h4 className="font-semibold">Disimpan sebagai teks biasa</h4>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">Plugin menyimpan catatan di vault sebagai file Markdown teks biasa. Catatan yang sudah memakai passphrase enkripsi belum bisa dibuka oleh plugin.</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-4 items-start">
                                        <div className="shrink-0 w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/50 flex items-center justify-center text-green-600 font-bold text-sm">✓</div>
                                        <div>
                                            <h4 className="font-semibold">Tersimpan di vault Obsidian Anda</h4>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">Setiap catatan disimpan sebagai file <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded text-xs">.md</code> di folder <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded text-xs">Satset Notes/</code> dalam vault Anda.</p>
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* === PANDUAN INSTALASI === */}
                        <div id="installation-guide">
                            <Card className="mb-8">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Download className="h-5 w-5 text-violet-600" />
                                        Panduan Instalasi
                                    </CardTitle>
                                    <CardDescription>
                                        Pilih metode instalasi yang sesuai untuk Anda
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <Tabs defaultValue="manual" className="w-full">
                                        <TabsList className="grid w-full grid-cols-2">
                                            <TabsTrigger value="manual">Instalasi Manual</TabsTrigger>
                                            <TabsTrigger value="community">Community Plugin</TabsTrigger>
                                        </TabsList>

                                        {/* Manual Installation Tab */}
                                        <TabsContent value="manual" className="space-y-6 mt-4">
                                            <div className="bg-amber-50 dark:bg-amber-950/30 rounded-lg p-4 border border-amber-200 dark:border-amber-800">
                                                <p className="text-sm text-amber-800 dark:text-amber-200">
                                                    <strong>ℹ️ Catatan:</strong> Saat ini plugin belum tersedia di Community Plugins karena masih dalam proses review oleh tim Obsidian. Gunakan metode manual berikut untuk menginstall.
                                                </p>
                                            </div>

                                            {/* Step 1 */}
                                            <div className="border rounded-lg p-4">
                                                <div className="flex items-center gap-3 mb-3">
                                                    <div className="w-8 h-8 rounded-full bg-violet-600 text-white flex items-center justify-center font-bold text-sm">1</div>
                                                    <h4 className="font-semibold text-lg">Download File Plugin</h4>
                                                </div>
                                                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                                                    Kunjungi halaman GitHub Releases dan download <strong>3 file</strong> berikut secara individual (jangan download source code):
                                                </p>
                                                <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 space-y-2">
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                                                        <code className="bg-gray-200 dark:bg-gray-700 px-2 py-0.5 rounded text-xs">main.js</code>
                                                        <span className="text-gray-500">— Kode utama plugin</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                                                        <code className="bg-gray-200 dark:bg-gray-700 px-2 py-0.5 rounded text-xs">manifest.json</code>
                                                        <span className="text-gray-500">— Metadata plugin</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                                                        <code className="bg-gray-200 dark:bg-gray-700 px-2 py-0.5 rounded text-xs">styles.css</code>
                                                        <span className="text-gray-500">— Stylesheet plugin</span>
                                                    </div>
                                                </div>
                                                <Button size="sm" className="mt-3" asChild>
                                                    <a href={GITHUB_RELEASES_URL} target="_blank" rel="noopener noreferrer">
                                                        <Download className="h-4 w-4 mr-2" />
                                                        Buka Halaman Download
                                                    </a>
                                                </Button>
                                            </div>

                                            {/* Step 2 */}
                                            <div className="border rounded-lg p-4">
                                                <div className="flex items-center gap-3 mb-3">
                                                    <div className="w-8 h-8 rounded-full bg-violet-600 text-white flex items-center justify-center font-bold text-sm">2</div>
                                                    <h4 className="font-semibold text-lg">Buat Folder Plugin</h4>
                                                </div>
                                                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                                                    Buka vault Obsidian Anda lalu buat folder baru di lokasi berikut:
                                                </p>
                                                <div className="bg-gray-900 dark:bg-gray-950 rounded-lg p-4 font-mono text-sm text-green-400 overflow-x-auto">
                                                    <p className="text-gray-500 mb-1"># Struktur folder vault Obsidian Anda:</p>
                                                    <p>📁 Your Vault/</p>
                                                    <p className="pl-4">📁 .obsidian/</p>
                                                    <p className="pl-8">📁 plugins/</p>
                                                    <p className="pl-12 text-yellow-400 font-bold">📁 satset-sync/     ← Buat folder ini</p>
                                                    <p className="pl-16">📄 main.js</p>
                                                    <p className="pl-16">📄 manifest.json</p>
                                                    <p className="pl-16">📄 styles.css</p>
                                                </div>
                                                <div className="bg-blue-50 dark:bg-blue-950/30 rounded-lg p-3 mt-3 border border-blue-200 dark:border-blue-800">
                                                    <p className="text-sm text-blue-800 dark:text-blue-200">
                                                        <strong>💡 Tips:</strong> Folder <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">.obsidian</code> adalah folder tersembunyi. Di Windows, aktifkan "Show hidden files" di File Explorer. Di macOS, tekan <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">Cmd + Shift + .</code>
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Step 3 */}
                                            <div className="border rounded-lg p-4">
                                                <div className="flex items-center gap-3 mb-3">
                                                    <div className="w-8 h-8 rounded-full bg-violet-600 text-white flex items-center justify-center font-bold text-sm">3</div>
                                                    <h4 className="font-semibold text-lg">Aktifkan Plugin</h4>
                                                </div>
                                                <ol className="text-sm text-gray-600 dark:text-gray-400 space-y-3 list-decimal list-inside">
                                                    <li>
                                                        <strong>Restart Obsidian</strong> — Tutup dan buka kembali Obsidian agar plugin terdeteksi.
                                                    </li>
                                                    <li>
                                                        Buka <strong>Settings</strong> (ikon gear) → <strong>Community Plugins</strong>.
                                                    </li>
                                                    <li>
                                                        Jika Anda melihat peringatan <em>"Restricted Mode"</em>, klik <strong>"Turn on community plugins"</strong> untuk menonaktifkan mode terbatas.
                                                    </li>
                                                    <li>
                                                        Scroll ke bawah dan cari <strong>"Satset Sync"</strong> di daftar plugin.
                                                    </li>
                                                    <li>
                                                        Klik toggle untuk <strong>mengaktifkan</strong> plugin.
                                                    </li>
                                                </ol>
                                            </div>
                                        </TabsContent>

                                        {/* Community Plugin Tab */}
                                        <TabsContent value="community" className="mt-4">
                                            <div className="text-center py-12">
                                                <Clock className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                                                <h3 className="text-lg font-semibold mb-2">Segera Hadir di Community Plugins</h3>
                                                <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-4">
                                                    Plugin ini sedang dalam proses review oleh tim Obsidian. Setelah disetujui, Anda bisa menginstall langsung dari menu <strong>Settings → Community Plugins → Browse</strong> di Obsidian.
                                                </p>
                                                <Badge variant="outline" className="text-violet-600 border-violet-300">
                                                    Status: Menunggu Review
                                                </Badge>
                                                <p className="text-xs text-gray-500 mt-4">
                                                    Estimasi waktu review: 1-2 minggu. Sementara itu, gunakan metode instalasi manual di tab sebelumnya.
                                                </p>
                                            </div>
                                        </TabsContent>
                                    </Tabs>
                                </CardContent>
                            </Card>
                        </div>

                        {/* === PANDUAN KONFIGURASI === */}
                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Settings className="h-5 w-5 text-violet-600" />
                                    Konfigurasi Plugin
                                </CardTitle>
                                <CardDescription>
                                    Setelah plugin diaktifkan, ikuti langkah berikut untuk menghubungkan akun Satset Anda
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* Step 1: Open Settings */}
                                <div className="flex gap-4 items-start">
                                    <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">1</div>
                                    <div>
                                        <h4 className="font-semibold">Buka Settings Plugin</h4>
                                        <p className="text-sm text-gray-600 dark:text-gray-400">
                                            Di Obsidian, buka <strong>Settings</strong> → <strong>Community Plugins</strong> → klik ikon gear (⚙️) di sebelah <strong>Satset Sync</strong>.
                                        </p>
                                    </div>
                                </div>

                                {/* Step 2: Login */}
                                <div className="flex gap-4 items-start">
                                    <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">2</div>
                                    <div>
                                        <h4 className="font-semibold">Masukkan Kredensial Satset</h4>
                                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                                            Masukkan <strong>email</strong> dan <strong>password</strong> akun Satset Anda. Ini digunakan untuk autentikasi.
                                        </p>
                                        <div className="bg-green-50 dark:bg-green-950/30 rounded-lg p-3 border border-green-200 dark:border-green-800">
                                            <p className="text-sm text-green-800 dark:text-green-200">
                                                <Lock className="h-4 w-4 inline mr-1" />
                                                <strong>Keamanan:</strong> Password Anda hanya digunakan untuk login. Password tidak pernah disimpan secara permanen; hanya token autentikasi yang disimpan secara lokal.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Step 3: Sync */}
                                <div className="flex gap-4 items-start">
                                    <div className="shrink-0 w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center text-violet-600 font-bold text-sm">3</div>
                                    <div>
                                        <h4 className="font-semibold">Jalankan Sinkronisasi</h4>
                                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                                            Setelah login berhasil, plugin akan memulai sinkronisasi otomatis. Anda juga bisa menggunakan fitur berikut:
                                        </p>
                                        <div className="grid sm:grid-cols-2 gap-3">
                                            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 border">
                                                <h5 className="text-sm font-semibold mb-1">🔄 Auto Sync</h5>
                                                <p className="text-xs text-gray-500">Plugin secara otomatis menyinkronkan catatan saat Obsidian dibuka.</p>
                                            </div>
                                            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 border">
                                                <h5 className="text-sm font-semibold mb-1">🔁 Force Resync</h5>
                                                <p className="text-xs text-gray-500">Gunakan command palette (<code className="bg-gray-200 dark:bg-gray-700 px-1 rounded text-xs">Ctrl+P</code>) → "Satset: Force Resync" untuk menyinkronkan ulang semua catatan.</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Step 4: Done */}
                                <div className="flex gap-4 items-start">
                                    <div className="shrink-0 w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/50 flex items-center justify-center text-green-600 font-bold text-sm">✓</div>
                                    <div>
                                        <h4 className="font-semibold">Selesai!</h4>
                                        <p className="text-sm text-gray-600 dark:text-gray-400">
                                            Catatan Anda sekarang tersimpan di folder <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded text-xs">Satset Notes/</code> di vault Obsidian. Buka folder tersebut untuk melihat catatan Anda dalam format Markdown.
                                        </p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* === KEAMANAN & ENKRIPSI === */}
                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Lock className="h-5 w-5 text-violet-600" />
                                    Keamanan &amp; Enkripsi
                                </CardTitle>
                                <CardDescription>
                                    Bagaimana Satset menjaga kerahasiaan catatan Anda
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border">
                                        <h4 className="font-semibold mb-2">🔐 Algoritma Enkripsi</h4>
                                        <div className="grid sm:grid-cols-2 gap-3 text-sm">
                                            <div>
                                                <p className="text-gray-500 text-xs mb-1">Enkripsi Data</p>
                                                <p className="font-mono text-violet-600">AES-256-GCM</p>
                                            </div>
                                            <div>
                                                <p className="text-gray-500 text-xs mb-1">Derivasi Kunci</p>
                                                <p className="font-mono text-violet-600">PBKDF2-SHA256 (600.000 iterasi, dari passphrase enkripsi)</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border">
                                        <h4 className="font-semibold mb-2">🛡️ Yang Dienkripsi dan yang Tidak</h4>
                                        <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                                            <li className="flex items-start gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                                Judul dan isi catatan dienkripsi <strong>sebelum</strong> dikirim ke server
                                            </li>
                                            <li className="flex items-start gap-2">
                                                <Lock className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                                File Markdown di vault Obsidian tidak dienkripsi oleh plugin. Gunakan enkripsi disk (BitLocker, FileVault, LUKS) bila perangkat Anda perlu dilindungi.
                                            </li>
                                            <li className="flex items-start gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                                Server hanya menyimpan data terenkripsi (ciphertext)
                                            </li>
                                            <li className="flex items-start gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                                Dekripsi hanya terjadi di perangkat Anda
                                            </li>
                                            <li className="flex items-start gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                                Password tidak pernah disimpan atau dikirim ke server dalam bentuk plain text
                                            </li>
                                        </ul>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* === FAQ === */}
                        <Card className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <HelpCircle className="h-5 w-5 text-violet-600" />
                                    Pertanyaan Umum (FAQ)
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Accordion type="single" collapsible className="w-full">

                                    <AccordionItem value="what-is-obsidian">
                                        <AccordionTrigger>Apa itu Obsidian?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Obsidian adalah aplikasi catatan berbasis Markdown yang menyimpan semua data Anda secara lokal di perangkat.
                                                Obsidian sangat populer di kalangan knowledge workers karena fitur backlinks, graph view, dan ekosistem plugin yang kaya.
                                                Anda bisa mengunduhnya gratis di <a href="https://obsidian.md" target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline">obsidian.md</a>.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="sync-direction">
                                        <AccordionTrigger>Apakah sinkronisasinya dua arah?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Tidak, saat ini sinkronisasi bersifat <strong>satu arah</strong> (Satset → Obsidian). Perubahan yang Anda buat langsung di file Obsidian tidak akan dikirim balik ke Satset.
                                                Fitur two-way sync sedang dalam pertimbangan untuk versi mendatang.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="password-safety">
                                        <AccordionTrigger>Apakah password saya aman?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Ya. Password Anda hanya digunakan untuk login ke akun Satset Anda, bukan untuk enkripsi catatan.
                                                Password <strong>tidak pernah disimpan</strong> secara permanen; hanya token autentikasi (session) yang disimpan secara lokal di perangkat Anda.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="notes-location">
                                        <AccordionTrigger>Di mana catatan disimpan di Obsidian?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Semua catatan dari Satset disimpan di folder <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">Satset Notes/</code> di root vault Obsidian Anda.
                                                Setiap catatan tersimpan sebagai file <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">.md</code> individual dengan judul catatan sebagai nama file.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="existing-notes">
                                        <AccordionTrigger>Apa yang terjadi dengan catatan Obsidian saya yang sudah ada?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Plugin ini hanya menulis ke folder <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">Satset Notes/</code>.
                                                Catatan Obsidian Anda yang sudah ada di folder lain <strong>tidak akan terpengaruh</strong> sama sekali.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="force-resync">
                                        <AccordionTrigger>Bagaimana cara melakukan Force Resync?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Buka Command Palette dengan menekan <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">Ctrl+P</code> (Windows/Linux) atau <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">Cmd+P</code> (macOS),
                                                lalu ketik <strong>"Satset: Force Resync"</strong> dan pilih perintah tersebut. Ini akan menghapus catatan lama dan mengunduh ulang semua catatan dari Satset.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="mobile">
                                        <AccordionTrigger>Apakah plugin ini bisa digunakan di mobile?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Ya! Plugin ini mendukung Obsidian Mobile (iOS dan Android). Proses instalasi manual di mobile sedikit berbeda —
                                                Anda perlu menggunakan file manager untuk menyalin file plugin ke folder <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">.obsidian/plugins/satset-sync/</code> di vault Anda.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>

                                    <AccordionItem value="opensource">
                                        <AccordionTrigger>Apakah plugin ini open source?</AccordionTrigger>
                                        <AccordionContent>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                Ya! Plugin ini bersifat open source di bawah lisensi MIT. Anda bisa melihat, mengaudit, dan berkontribusi ke kode sumber di{" "}
                                                <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline">
                                                    GitHub
                                                </a>.
                                            </p>
                                        </AccordionContent>
                                    </AccordionItem>
                                </Accordion>
                            </CardContent>
                        </Card>

                        {/* === CTA Bottom === */}
                        <Card className="border-violet-200 dark:border-violet-800">
                            <CardContent className="text-center py-8">
                                <h3 className="text-xl font-semibold mb-2">Siap untuk Mencoba?</h3>
                                <p className="text-gray-600 dark:text-gray-400 mb-6">
                                    Download plugin sekarang dan sinkronkan catatan Satset Anda ke Obsidian.
                                </p>
                                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                                    <Button size="lg" className="bg-violet-600 hover:bg-violet-700" asChild>
                                        <a href={GITHUB_RELEASES_URL} target="_blank" rel="noopener noreferrer">
                                            <Download className="h-5 w-5 mr-2" />
                                            Download Plugin
                                        </a>
                                    </Button>
                                    <Button size="lg" variant="outline" asChild>
                                        <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">
                                            <ExternalLink className="h-5 w-5 mr-2" />
                                            Lihat di GitHub
                                        </a>
                                    </Button>
                                    <Link to="/app/integrations">
                                        <Button size="lg" variant="ghost">
                                            <ArrowRight className="h-5 w-5 mr-2" />
                                            Kelola API Keys
                                        </Button>
                                    </Link>
                                </div>
                            </CardContent>
                        </Card>

                    </div>
                </div>
            </div>
        </>
    );
};

export default ObsidianSync;
