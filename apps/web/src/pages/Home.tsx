/**
 * @file Public marketing landing page.
 *
 * @route /
 * @access Public — this is the unauthenticated entry point of the application.
 * @exports Home — Default page component rendered for the root route.
 * @see Index.tsx for the authenticated main notes dashboard at /app.
 */
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Search, Star, Smartphone, Zap, Bot, Lock, Cloud, Tag, FileCode, BookOpen } from "lucide-react";
import { Link } from "react-router";
import { Helmet } from "react-helmet-async";
import { securityClaims } from "@/content/securityClaims";

/**
 * Public marketing landing page component.
 *
 * Renders the main landing page featuring hero copy, feature cards, pricing
 * teaser, and call-to-action buttons. This is the first page visitors see
 * before signing in or signing up.
 *
 * @route /
 * @returns The Home page UI.
 */
const Home = () => {
  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/`;
  const title = "Satset Note-taking - Aplikasi Pencatat Super Cepat dengan E2E Encryption";
  const description = securityClaims.tagline;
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

        {/* Structured Data - SoftwareApplication Schema */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Satset Note-taking",
            "applicationCategory": "ProductivityApplication",
            "operatingSystem": "Web Browser",
            "offers": [
              {
                "@type": "Offer",
                "name": "Free",
                "price": "0",
                "priceCurrency": "USD"
              },
              {
                "@type": "Offer",
                "name": "Pro",
                "price": "8.00",
                "priceCurrency": "USD",
                "billingIncrement": "P1M"
              },
              {
                "@type": "Offer",
                "name": "Team",
                "price": "12.00",
                "priceCurrency": "USD",
                "billingIncrement": "P1M",
                "unitText": "per user per month"
              }
            ],
            "description": securityClaims.jsonLdDescription,
            "featureList": [
              securityClaims.jsonLdFeature,
              "Instant Search",
              "Auto Backup & Sync",
              "Pin & Archive",
              "Smart Labels",
              "AI Powered",
              "Import/Export"
            ],
            "screenshot": imageUrl,
            "url": siteUrl,
            "author": {
              "@type": "Person",
              "name": "Iwan Kurniawan",
              "url": "https://belajarcarabelajar.com"
            }
          })}
        </script>
      </Helmet>
      <div className="min-h-screen overflow-x-hidden bg-linear-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
        {/* Header */}
        <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xs border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-4 sm:py-6">
              <div className="flex items-center space-x-2 min-w-0">
                <FileText className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600 shrink-0" />
                <h1 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-white">
                  <span className="sm:hidden">Satset</span>
                  <span className="hidden sm:inline">Satset Note-taking</span>
                </h1>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
                <Link to="/blog" className="hidden sm:inline-block">
                  <Button variant="ghost" size="sm" className="text-xs sm:text-sm h-8 sm:h-10 px-2 sm:px-4">
                    Blog
                  </Button>
                </Link>
                <Link to="/pricing" className="hidden sm:inline-block">
                  <Button variant="ghost" size="sm" className="text-xs sm:text-sm h-8 sm:h-10 px-2 sm:px-4">
                    Pricing
                  </Button>
                </Link>
                {/* Prefetch Auth and Index chunks on hover to reduce perceived load time */}
                <Link to="/auth" onMouseEnter={() => import("@/pages/Auth")}>
                  <Button variant="outline" size="sm" className="text-xs sm:text-sm h-8 sm:h-10 px-2 sm:px-4">Sign In</Button>
                </Link>
                <Link to="/app" onMouseEnter={() => import("@/pages/Index")}>
                  <Button size="sm" className="text-xs sm:text-sm h-8 sm:h-10 px-3 sm:px-4">Get Started</Button>
                </Link>
              </div>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-20 landscape:py-6">
          <div className="text-center">
            <h2 className="text-4xl md:text-6xl font-bold text-gray-900 dark:text-white mb-6">
              Capture Ideas <span className="text-blue-600">Blazingly Fast</span>
            </h2>
            <p className="text-lg sm:text-xl text-gray-600 dark:text-gray-300 mb-8 max-w-3xl mx-auto">
              {securityClaims.tagline} <span className="hidden sm:inline">Fasilitasi second brain velocity: segala sesuatunya tentang speed, kemudahan akses, privasi yang dijaga, dan membuat Anda tetap fokus pada isi catatan, bukan klik sana-sini.</span>
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/app" onMouseEnter={() => import("@/pages/Index")}>
                <Button size="lg" className="w-full sm:w-auto">
                  Mulai Satset Sekarang
                </Button>
              </Link>
              <Link to="/beginner-guide">
                <Button variant="outline" size="lg" className="w-full sm:w-auto gap-2">
                  <BookOpen className="h-5 w-5" />
                  Panduan Pemula
                </Button>
              </Link>
              <Link to="/satset-principles" className="hidden sm:block">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Prinsip Satset
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="text-center mb-16">
            <h3 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
              Fokus pada makna, bukan kerumitan
            </h3>
            <p className="text-lg text-gray-600 dark:text-gray-300">
              Nikmati kecepatan, agility, dan kemudahan dalam setiap detik mencatat. Tidak ada pengalaman yang membebani—hanya flow yang mulus dan gesit.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card>
              <CardHeader>
                <Lock className="h-12 w-12 text-red-600 mb-4" />
                <CardTitle>{securityClaims.featureTitle}</CardTitle>
                <CardDescription>
                  {securityClaims.featureDescription}
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Search className="h-12 w-12 text-blue-600 mb-4" />
                <CardTitle>Cari Instan</CardTitle>
                <CardDescription>
                  Temukan setiap catatan dalam hitungan detik tanpa hambatan—tidak ada kerumitan mencari, selalu satset.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Cloud className="h-12 w-12 text-cyan-600 mb-4" />
                <CardTitle>Auto Backup & Sync</CardTitle>
                <CardDescription>
                  Catatan tersimpan aman di cloud dan tersinkronisasi otomatis di semua perangkat—tidak ada risiko kehilangan data.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Star className="h-12 w-12 text-yellow-500 mb-4" />
                <CardTitle>Pin & Archive</CardTitle>
                <CardDescription>
                  Pin catatan penting untuk akses cepat atau arsipkan yang sudah selesai—organisasi tanpa ribet.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Tag className="h-12 w-12 text-pink-600 mb-4" />
                <CardTitle>Smart Labels</CardTitle>
                <CardDescription>
                  Label otomatis dengan AI atau manual—filter dan kategorisasi catatan jadi mudah dan cepat.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Smartphone className="h-12 w-12 text-green-600 mb-4" />
                <CardTitle>Fleksibel di Mana Saja</CardTitle>
                <CardDescription>
                  Tidak peduli di laptop atau mobile—semuanya terasa ringan, responsif, dan selalu siap saat ide datang.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Zap className="h-12 w-12 text-orange-600 mb-4" />
                <CardTitle>Respons Super-cepat</CardTitle>
                <CardDescription>
                  Setiap tindakan dan perubahan dicatat langsung, bebas delay—semua tentang velocity dan agility berpikir.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Bot className="h-12 w-12 text-indigo-600 mb-4" />
                <CardTitle>AI Powered</CardTitle>
                <CardDescription>
                  Biarkan AI membantu Anda: judul dan label catatan otomatis agar Anda bisa fokus sepenuhnya ke konten.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <FileCode className="h-12 w-12 text-teal-600 mb-4" />
                <CardTitle>Import/Export</CardTitle>
                <CardDescription>
                  Import catatan dari file atau export untuk backup—data Anda tetap portabel dan mudah dipindahkan.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* CTA Section */}
        <section className="bg-blue-600 dark:bg-blue-700">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="text-center">
              <h3 className="text-3xl font-bold text-white mb-4">
                Siap merasakan kecepatan pencatatan satset?
              </h3>
              <p className="text-xl text-blue-100 mb-8">
                Ribuan pengguna telah membuktikan: satset itu lebih bermakna—langsung coba sekarang!
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link to="/app">
                  <Button size="lg" variant="secondary">
                    Satset Mulai Gratis
                  </Button>
                </Link>
                <Link to="/pricing">
                  <Button size="lg" variant="outline" className="bg-transparent text-white border-white hover:bg-white/10 hover:text-white">
                    Lihat Paket & Harga
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="bg-gray-900 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="text-center">
              <div className="flex items-center justify-center space-x-2 mb-4">
                <FileText className="h-6 w-6" />
                <span className="text-lg font-semibold">Satset Note-taking</span>
              </div>
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 mb-4">
                <Link to="/blog" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Blog
                </Link>
                <Link to="/pricing" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Pricing
                </Link>
                <Link to="/demo" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Try Demo
                </Link>
                <Link to="/app/shortcuts" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Keyboard Shortcuts
                </Link>
                <Link to="/about" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  About Creator
                </Link>
                <Link to="/satset-principles" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Satset Principles
                </Link>
                <Link to="/beginner-guide" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Panduan Pemula
                </Link>
                <Link to="/help" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Help Center
                </Link>
                <Link to="/security" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Security
                </Link>
                <Link to="/changelog" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Changelog
                </Link>
                <Link to="/status" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Status
                </Link>
                <Link to="/privacy" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Privacy Policy
                </Link>
                <Link to="/terms" className="text-gray-400 hover:text-white transition-colors py-2 inline-block">
                  Terms of Service
                </Link>
              </div>
              <p className="text-gray-400 text-sm">
                © 2026 Satset Note-taking. All rights reserved.
              </p>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
};

export default Home;
