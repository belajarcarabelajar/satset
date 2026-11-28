/**
 * @file QuickStartGuide.tsx
 * @description Five-step quick start section for new users on the beginner guide
 * page. Renders numbered step cards sourced from `quickStartSteps` in
 * `@/lib/guideContent`, followed by a congratulations callout.
 *
 * Exported: {@link QuickStartGuide}
 *
 * @module components/guide
 */

import { Card } from "@/components/ui/card";
import { quickStartSteps } from "@/lib/guideContent";
import { CheckCircle2 } from "lucide-react";

/**
 * Quick-start steps section for new users.
 *
 * Renders each step from `quickStartSteps` as an icon+numbered card with a
 * description. Appended with a congratulatory callout that encourages
 * exploring advanced features.
 */
export const QuickStartGuide = () => {
  return (
    <section id="quick-start" className="scroll-mt-20">
      <div className="mb-8">
        <h2 className="text-3xl font-bold mb-3">🚀 Mulai dalam 5 Menit</h2>
        <p className="text-foreground/70 dark:text-foreground/80">
          Ikuti langkah-langkah sederhana ini untuk membuat note pertama Anda dan
          mulai menggunakan Satset Note-Taking.
        </p>
      </div>

      <div className="space-y-6">
        {quickStartSteps.map((step, index) => (
          <Card key={index} className="p-6 hover:shadow-lg transition-shadow">
            <div className="flex gap-4">
              <div className="shrink-0">
                <div className="w-12 h-12 rounded-full bg-primary/15 flex items-center justify-center text-2xl">
                  {step.icon}
                </div>
              </div>
              <div className="flex-1">
                <div className="flex items-start gap-3 mb-2">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold">
                    {step.number}
                  </span>
                  <h3 className="text-xl font-semibold mt-0.5">{step.title}</h3>
                </div>
                <p className="text-foreground/70 dark:text-foreground/80 leading-relaxed ml-11">
                  {step.description}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-8 p-6 rounded-lg bg-primary/10 border border-primary/30">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-primary shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold mb-1">Selamat! 🎉</h4>
            <p className="text-sm text-foreground/70 dark:text-foreground/80">
              Setelah menyelesaikan 5 langkah di atas, Anda sudah siap menggunakan
              Satset Note-Taking! Scroll ke bawah untuk mempelajari fitur-fitur
              advanced yang akan meningkatkan produktivitas Anda.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
