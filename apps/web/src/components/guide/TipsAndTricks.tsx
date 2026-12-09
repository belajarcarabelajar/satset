/**
 * @file TipsAndTricks.tsx
 * @description Tips and tricks section for the beginner guide page.
 * Renders a grid of tip cards sourced from `tips` in `@/lib/guideContent`,
 * followed by a summary of the five Satset core principles.
 *
 * Exported: {@link TipsAndTricks}
 *
 * @module components/guide
 */

import { Card } from "@/components/ui/card";
import { tips } from "@/lib/guideContent";
import { Lightbulb } from "lucide-react";

/**
 * Tips & tricks section for the beginner guide.
 *
 * Renders each tip from `@/lib/guideContent#tips` as a two-column icon+text
 * card. Appended with a bonus section outlining Satset's five core principles.
 */
export const TipsAndTricks = () => {
  return (
    <section id="tips-tricks" className="scroll-mt-20">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-3">
          <Lightbulb className="w-8 h-8 text-primary" />
          <h2 className="text-3xl font-bold">💡 Tips & Trik</h2>
        </div>
        <p className="text-foreground/70 dark:text-foreground/80">
          Best practices dan tips dari power users untuk memaksimalkan produktivitas
          Anda dengan Satset Note-Taking.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {tips.map((tip, index) => {
          const Icon = tip.icon;
          return (
            <Card
              key={index}
              className="p-6 hover:shadow-lg transition-all hover:scale-[1.02]"
            >
              <div className="flex gap-4">
                <div className="shrink-0">
                  <div className="w-12 h-12 rounded-lg bg-primary/15 flex items-center justify-center">
                    <Icon className="w-6 h-6 text-primary" />
                  </div>
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-2 text-lg">{tip.title}</h3>
                  <p className="text-sm text-foreground/70 dark:text-foreground/80 leading-relaxed">
                    {tip.description}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-8 p-6 rounded-lg bg-linear-to-br from-primary/15 to-primary/10 border border-primary/30">
        <h3 className="font-semibold mb-3 flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-primary" />
          Bonus Tip: Satset Principles
        </h3>
        <p className="text-sm text-foreground/70 dark:text-foreground/80 mb-3">
          Satset dibangun dengan 5 prinsip inti untuk memaksimalkan produktivitas Anda:
        </p>
        <ul className="space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <span className="text-primary font-bold">⚡</span>
            <span>
              <strong>Velocity</strong> - Capture ide secepat Anda berpikir
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary font-bold">✨</span>
            <span>
              <strong>Simplicity</strong> - UI minimal tanpa fitur berlebihan
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary font-bold">🚀</span>
            <span>
              <strong>Immediacy</strong> - Instant search dan sinkronisasi cloud
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary font-bold">🤖</span>
            <span>
              <strong>Intelligence</strong> - AI untuk productivity
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary font-bold">🔒</span>
            <span>
              <strong>Security</strong> - judul dan isi catatan terenkripsi di perangkat
            </span>
          </li>
        </ul>
        <p className="text-sm text-foreground/70 dark:text-foreground/80 mt-3">
          Pelajari lebih lanjut di halaman{" "}
          <a
            href="/satset-principles"
            className="text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Satset Principles
          </a>
          .
        </p>
      </div>
    </section>
  );
};
