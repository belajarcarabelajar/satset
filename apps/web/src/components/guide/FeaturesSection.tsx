/**
 * @file FeaturesSection.tsx
 * @description Detailed feature walkthrough section for the beginner guide page.
 * Iterates over `guideSections` from `@/lib/guideContent`, rendering each
 * feature as a card with an icon, description, step-by-step "How to use"
 * instructions, and optional tips highlighted in an `Alert`.
 *
 * Exported: {@link FeaturesSection}
 *
 * @module components/guide
 */

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Lightbulb, Info } from "lucide-react";
import { guideSections } from "@/lib/guideContent";

/**
 * Comprehensive feature walkthrough section for the beginner guide.
 *
 * Renders each section from `guideSections` (`@/lib/guideContent`) as a
 * scroll-target `<section>` element. Each feature within a section is a
 * card containing "How to use" steps and optional tips.
 */
export const FeaturesSection = () => {
  return (
    <div className="space-y-16">
      <div className="-mb-8">
        <h2 className="text-3xl font-bold mb-3">✨ Fitur Lengkap</h2>
        <p className="text-foreground/70 dark:text-foreground/80">
          Jelajahi semua fitur Satset Note-Taking yang dirancang untuk meningkatkan
          produktivitas Anda.
        </p>
      </div>

      {guideSections.map((section) => {
        const SectionIcon = section.icon;
        return (
          <section key={section.id} id={section.id} className="scroll-mt-20">
            <div className="mb-6">
              <div className="flex items-center gap-3 mb-2">
                <SectionIcon className="w-6 h-6 text-primary" />
                <h3 className="text-2xl font-bold">{section.title}</h3>
              </div>
              <p className="text-foreground/70 dark:text-foreground/80">{section.description}</p>
            </div>

            <div className="space-y-6">
              {section.features?.map((feature, index) => {
                const FeatureIcon = feature.icon;
                return (
                  <Card key={index} className="p-6">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="shrink-0 w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <FeatureIcon className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-start justify-between gap-4 mb-2">
                          <h4 className="text-lg font-semibold">
                            {feature.title}
                          </h4>
                          {feature.shortcut && (
                            <Badge variant="secondary" className="font-mono text-xs">
                              {feature.shortcut}
                            </Badge>
                          )}
                        </div>
                        <p className="text-foreground/70 dark:text-foreground/80 text-sm mb-4">
                          {feature.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <h5 className="font-semibold text-sm mb-2 flex items-center gap-2">
                          <Info className="w-4 h-4" />
                          Cara Menggunakan:
                        </h5>
                        <ol className="list-decimal list-inside space-y-1.5 text-sm text-foreground/80 ml-6">
                          {feature.howTo.map((step, stepIndex) => (
                            <li key={stepIndex} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>

                      {feature.tips && feature.tips.length > 0 && (
                        <Alert className="border-primary/30 bg-primary/10">
                          <Lightbulb className="h-4 w-4 text-primary" />
                          <AlertDescription>
                            <p className="font-semibold text-sm mb-2">
                              Tips & Trik:
                            </p>
                            <ul className="list-disc list-inside space-y-1 text-sm">
                              {feature.tips.map((tip, tipIndex) => (
                                <li key={tipIndex} className="leading-relaxed">
                                  {tip}
                                </li>
                              ))}
                            </ul>
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
