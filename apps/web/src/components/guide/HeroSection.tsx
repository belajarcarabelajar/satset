/**
 * @file HeroSection.tsx
 * @description Hero banner at the top of the beginner guide page.
 * Displays the app name, a tagline, two action buttons (scroll to Quick Start
 * and jump to Keyboard Shortcuts), and three key feature stat cards.
 *
 * Exported: {@link HeroSection}
 *
 * @module components/guide
 */

import { BookOpen, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { securityClaims } from "@/content/securityClaims";

/** Props for the {@link HeroSection} component. */
interface HeroSectionProps {
  /** Callback that smoothly scrolls the page to the Quick Start guide section. */
  onScrollToQuickStart: () => void;
}

/**
 * Hero banner for the beginner guide page.
 *
 * Renders a gradient background with the guide title, a short welcome paragraph,
 * two CTA buttons, and three stat highlights (feature count, encryption badge,
 * speed badge).
 *
 * @param props - {@link HeroSectionProps}
 */
export const HeroSection = ({ onScrollToQuickStart }: HeroSectionProps) => {
  return (
    <div className="relative overflow-hidden bg-linear-to-br from-primary/20 via-primary/10 to-background border-b">
      <div className="relative max-w-4xl mx-auto px-6 py-16 text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10 mb-6">
          <BookOpen className="w-10 h-10 text-primary" />
        </div>

        <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-linear-to-r from-primary to-primary/80 dark:from-foreground dark:to-foreground/70 bg-clip-text text-transparent">
          Panduan Lengkap Satset Note-Taking
        </h1>

        <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
          Selamat datang! Panduan ini akan membantu Anda menguasai semua fitur
          Satset Note-Taking dalam waktu singkat. Dari membuat note pertama hingga
          fitur AI canggih, semua ada di sini.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
          <Button
            size="lg"
            onClick={onScrollToQuickStart}
            className="gap-2"
          >
            <Sparkles className="w-5 h-5" />
            Mulai Sekarang (5 Menit)
          </Button>

          <Button
            size="lg"
            variant="outline"
            onClick={() => {
              const element = document.getElementById('keyboard-shortcuts');
              element?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            Lihat Keyboard Shortcuts
          </Button>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          <div className="p-4 rounded-lg bg-background/80 supports-backdrop-filter:bg-background/60 backdrop-blur-sm border">
            <div className="text-3xl font-bold text-primary mb-2">20+</div>
            <div className="text-sm text-foreground/70 dark:text-foreground/80">Fitur Lengkap</div>
          </div>
          <div className="p-4 rounded-lg bg-background/80 supports-backdrop-filter:bg-background/60 backdrop-blur-sm border">
            <div className="text-3xl font-bold text-primary mb-2">🔒</div>
            <div className="text-sm text-foreground/70 dark:text-foreground/80">{securityClaims.badge}</div>
            <div className="text-xs text-foreground/60 dark:text-foreground/70 mt-1">{securityClaims.badgeNote}</div>
          </div>
          <div className="p-4 rounded-lg bg-background/80 supports-backdrop-filter:bg-background/60 backdrop-blur-sm border">
            <div className="text-3xl font-bold text-primary mb-2">⚡</div>
            <div className="text-sm text-foreground/70 dark:text-foreground/80">Lightning Fast</div>
          </div>
        </div>
      </div>
    </div>
  );
};
