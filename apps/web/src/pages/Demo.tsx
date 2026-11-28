/**
 * @file Demo page showcasing Satset Notetaking features without an account.
 *
 * @route /demo
 * @access Public
 * @exports Demo — Default page component providing an interactive feature preview.
 * @see src/components/demo/ for the individual demo preview components.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Play, CheckCircle } from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import InteractiveDemo from "@/components/demo/InteractiveDemo";
import {
  FeaturePreviewDashboard,
  FeaturePreviewNoteEditor,
  FeaturePreviewAudioRecording,
  FeaturePreviewObsidianSync,
  FeaturePreviewTelegramIntegration,
  FeaturePreviewStats
} from '@/components/demo/previews';

/**
 * Demo page component.
 *
 * Provides an interactive, account-free preview of Satset Notetaking's key
 * features: the note editor, audio recording, Obsidian sync, Telegram
 * integration, and statistics dashboard. Encourages visitors to sign up.
 *
 * @route /demo
 * @returns The Demo page UI.
 */
const Demo = () => {
  const navigate = useNavigate();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/demo`;
  const title = "Interactive Demo - Coba Satset Note-taking Gratis";
  const description = "Jelajahi fitur Satset Note-taking secara interaktif. Lihat tampilan dashboard, coba editor dengan AI auto-title & labels, dan pelajari fitur audio recording, Obsidian sync, dan integrasi Telegram.";
  const imageUrl = `${siteUrl}/social-images/demo-og.png`;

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

        {/* Structured Data - WebApplication Demo Schema */}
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
              "name": "Satset Note-taking",
              "applicationCategory": "ProductivityApplication",
              "operatingSystem": "Web Browser",
              "featureList": "AI Auto-Title, AI Auto-Labels, Audio Recording, Obsidian Sync, Telegram Integration, Keyboard Shortcuts, Dark/Light Theme",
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

      <div className="min-h-screen bg-background">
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
              <div className="flex-1">
                <h1 className="text-3xl font-bold flex items-center gap-2">
                  <Play className="h-8 w-8 text-primary" />
                  Demo Interaktif
                </h1>
                <p className="text-muted-foreground">
                  Jelajahi Satset tanpa perlu mendaftar
                </p>
              </div>
            </div>

            {/* Hero CTA */}
            <Card className="mb-8 border-2 border-primary/20 bg-linear-to-r from-primary/5 to-primary/10">
              <CardContent className="py-8 text-center">
                <h2 className="text-2xl font-bold mb-4">Lihat Bagaimana Satset Bekerja</h2>
                <p className="text-muted-foreground mb-6 max-w-2xl mx-auto">
                  Jelajahi fitur-fitur Satset langsung dari browser Anda.
                  Coba demo interaktif di bawah, atau lihat tampilan fitur-fitur utama.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Button size="lg" onClick={() => navigate('/auth')}>
                    Buat Akun Gratis
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <a href="#interactive-demo">Coba Demo</a>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Visual Feature Gallery */}
            <div className="mb-8">
              <h2 className="text-2xl font-bold mb-2">Fitur-Fitur Utama</h2>
              <p className="text-muted-foreground mb-6">
                Tampilan fitur-fitur yang tersedia di Satset Note-taking
              </p>

              {/* Tab navigation untuk switch antar preview */}
              <Tabs defaultValue="dashboard" className="w-full">
                <TabsList className="grid w-full grid-cols-2 sm:grid-cols-3 md:grid-cols-6 h-auto mb-4 bg-muted/50 p-1">
                  <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                  <TabsTrigger value="editor">Editor & AI</TabsTrigger>
                  <TabsTrigger value="audio">Audio</TabsTrigger>
                  <TabsTrigger value="obsidian">Obsidian</TabsTrigger>
                  <TabsTrigger value="telegram">Telegram</TabsTrigger>
                  <TabsTrigger value="stats">Statistik</TabsTrigger>
                </TabsList>
                <TabsContent value="dashboard">
                  <FeaturePreviewDashboard />
                </TabsContent>
                <TabsContent value="editor">
                  <FeaturePreviewNoteEditor />
                </TabsContent>
                <TabsContent value="audio">
                  <FeaturePreviewAudioRecording />
                </TabsContent>
                <TabsContent value="obsidian">
                  <FeaturePreviewObsidianSync />
                </TabsContent>
                <TabsContent value="telegram">
                  <FeaturePreviewTelegramIntegration />
                </TabsContent>
                <TabsContent value="stats">
                  <FeaturePreviewStats />
                </TabsContent>
              </Tabs>
            </div>

            {/* Interactive Demo */}
            <div className="mb-8" id="interactive-demo">
              <div className="mb-6">
                <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
                  <Play className="h-6 w-6 text-primary" />
                  Coba Sekarang - Demo Interaktif
                </h2>
                <p className="text-muted-foreground">
                  Demo fungsional dengan pengalaman note-taking nyata. Semua perubahan tersimpan di localStorage browser Anda.
                </p>
              </div>
              <InteractiveDemo />
              <div className="mt-6 p-4 bg-muted/50 rounded-lg">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-green-500" />
                  Apa yang bisa Anda coba:
                </h3>
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  <ul className="space-y-2 text-muted-foreground">
                    <li>✨ Generate judul otomatis dengan AI</li>
                    <li>🏷️ Generate label untuk kategorisasi</li>
                    <li>📝 Buat, edit, dan hapus catatan</li>
                    <li>📌 Sematkan catatan penting ke atas</li>
                  </ul>
                  <ul className="space-y-2 text-muted-foreground">
                    <li>🔍 Filter catatan berdasarkan label</li>
                    <li>⌨️ Keyboard shortcuts (Ctrl+T, Ctrl+L, Ctrl+M)</li>
                    <li>💾 Tersimpan otomatis di browser</li>
                    <li>🔄 Reset demo kapan saja</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Final CTA */}
            <Card className="mb-8 bg-primary text-primary-foreground">
              <CardContent className="py-8 text-center">
                <h2 className="text-2xl font-bold mb-4">Siap Mencoba Versi Lengkap?</h2>
                <p className="mb-6 opacity-90">
                  Dapatkan akses ke semua fitur: AI title & labels, audio recording,
                  Obsidian sync, integrasi Telegram, dan banyak lagi.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Button size="lg" variant="secondary" onClick={() => navigate('/auth')}>
                    Buat Akun Gratis
                  </Button>
                  <Button size="lg" variant="outline"
                    className="bg-transparent border-primary-foreground text-primary-foreground hover:bg-primary-foreground/10"
                    onClick={() => navigate('/beginner-guide')}
                  >
                    Panduan Pemula
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Back Button */}
            <div className="flex justify-center">
              <Button onClick={() => navigate('/')} variant="ghost">
                Kembali ke Beranda
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Demo;
