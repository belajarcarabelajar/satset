/**
 * @file Beginner guide page for new Satset Notetaking users.
 *
 * @route /beginner-guide
 * @access Public
 * @exports BeginnerGuide — Default page component assembling the onboarding guide sections.
 * @see src/components/guide/ for the individual guide section components.
 */
import { Helmet } from "react-helmet-async";
import { QuickStartGuide } from "@/components/guide/QuickStartGuide";
import { FeaturesSection } from "@/components/guide/FeaturesSection";
import { KeyboardShortcuts } from "@/components/guide/KeyboardShortcuts";
import { TipsAndTricks } from "@/components/guide/TipsAndTricks";
import { FAQ } from "@/components/guide/FAQ";
import { TableOfContents } from "@/components/guide/TableOfContents";
import { HeroSection } from "@/components/guide/HeroSection";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Home } from "lucide-react";
import { useNavigate } from "react-router";
import { Separator } from "@/components/ui/separator";

/**
 * Beginner guide page component.
 *
 * Assembles the full onboarding guide from composable section components:
 * hero, quick-start checklist, feature overview, keyboard shortcuts, tips
 * and tricks, and FAQ. Includes smooth-scroll navigation via a table of
 * contents sidebar.
 *
 * @route /beginner-guide
 * @returns The BeginnerGuide page UI.
 */
const BeginnerGuide = () => {
  const navigate = useNavigate();

  const scrollToQuickStart = () => {
    const element = document.getElementById("quick-start");
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>Panduan Lengkap | Satset Notes — Cara Mulai Mencatat dengan Efektif</title>
        <meta name="description" content="Pelajari cara menggunakan Satset Notes dari awal. Panduan langkah demi langkah untuk pemula: quick start, fitur utama, keyboard shortcuts, tips & tricks, dan FAQ." />
        <meta property="og:title" content="Panduan Lengkap — Satset Notes" />
        <meta property="og:description" content="Panduan lengkap untuk pemula yang ingin mulai mencatat dengan efektif menggunakan Satset Notes. Quick start, fitur, shortcuts, dan tips." />
        <meta property="og:type" content="article" />
        <meta property="og:url" content="https://satset.belajarcarabelajar.com/beginner-guide" />
        <meta property="og:image" content="https://satset.belajarcarabelajar.com/og-image.webp" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Panduan Lengkap — Satset Notes" />
        <meta name="twitter:description" content="Pelajari cara menggunakan Satset Notes dari awal. Panduan langkah demi langkah untuk pemula." />
        <link rel="canonical" href="https://satset.belajarcarabelajar.com/beginner-guide" />
      </Helmet>

      {/* Header Navigation */}
      <div className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur-sm supports-backdrop-filter:bg-background/60">
        <div className="container flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(-1)}
              className="gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali
            </Button>
            <Separator orientation="vertical" className="h-6" />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/")}
              className="gap-2"
            >
              <Home className="w-4 h-4" />
              Home
            </Button>
          </div>
          <h1 className="font-semibold text-sm hidden sm:block">
            Panduan Lengkap Satset Note-Taking
          </h1>
        </div>
      </div>

      {/* Hero Section */}
      <HeroSection onScrollToQuickStart={scrollToQuickStart} />

      {/* Main Content */}
      <div className="container px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8">
          {/* Main Content Area */}
          <div className="space-y-16">
            <QuickStartGuide />
            <Separator />
            <FeaturesSection />
            <Separator />
            <KeyboardShortcuts />
            <Separator />
            <TipsAndTricks />
            <Separator />
            <FAQ />
          </div>

          {/* Table of Contents Sidebar */}
          <aside className="hidden lg:block">
            <TableOfContents />
          </aside>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="border-t bg-muted/50">
        <div className="container px-4 py-12 text-center">
          <h2 className="text-2xl font-bold mb-3">Siap Mulai Menggunakan Satset?</h2>
          <p className="text-foreground/70 dark:text-foreground/80 mb-6 max-w-2xl mx-auto">
            Sekarang Anda sudah menguasai semua fitur Satset Note-Taking. Saatnya
            menerapkan ilmu Anda dan mulai produktif!
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Button size="lg" onClick={() => navigate("/")}>
              Mulai Menulis Note
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => navigate("/satset-principles")}
            >
              Pelajari Satset Principles
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BeginnerGuide;
