/**
 * @file KeyboardShortcuts.tsx
 * @description Keyboard shortcuts reference section for the beginner guide page.
 * Groups shortcuts from `keyboardShortcuts` (`@/lib/guideContent`) by category
 * and renders each group as a card with a table-like list.
 *
 * Exported: {@link KeyboardShortcuts}
 *
 * @module components/guide
 */

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { keyboardShortcuts } from "@/lib/guideContent";
import { Keyboard } from "lucide-react";

/**
 * Keyboard shortcut reference section.
 *
 * Extracts unique categories from `keyboardShortcuts`, renders each as a card
 * with a shaded header and a divided list of shortcut rows showing the action
 * name, description, and key badge.
 */
export const KeyboardShortcuts = () => {
  // Group shortcuts by category
  const categories = Array.from(
    new Set(keyboardShortcuts.map((s) => s.category))
  );

  return (
    <section id="keyboard-shortcuts" className="scroll-mt-20">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-3">
          <Keyboard className="w-8 h-8 text-primary" />
          <h2 className="text-3xl font-bold">⌨️ Keyboard Shortcuts</h2>
        </div>
        <p className="text-foreground/70 dark:text-foreground/80">
          Kuasai keyboard shortcuts untuk workflow yang super cepat. Tidak perlu
          menggunakan mouse untuk operasi umum!
        </p>
      </div>

      <div className="space-y-6">
        {categories.map((category) => {
          const categoryShortcuts = keyboardShortcuts.filter(
            (s) => s.category === category
          );

          return (
            <Card key={category} className="overflow-hidden">
              <div className="bg-muted px-6 py-3 border-b">
                <h3 className="font-semibold">{category}</h3>
              </div>
              <div className="divide-y">
                {categoryShortcuts.map((shortcut, index) => (
                  <div
                    key={index}
                    className="px-6 py-4 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex-1">
                        <div className="font-medium mb-1">{shortcut.action}</div>
                        <div className="text-sm text-foreground/70 dark:text-foreground/80">
                          {shortcut.description}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="font-mono text-sm px-3 py-1.5 w-fit"
                      >
                        {shortcut.keys}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-6 p-4 rounded-lg bg-primary/10 border border-primary/30">
        <p className="text-sm text-foreground/70 dark:text-foreground/80">
          <strong>💡 Pro Tip:</strong> Anda tidak perlu menghafal semua shortcuts
          sekaligus. Mulai dengan yang paling sering Anda gunakan seperti Ctrl+M
          (buat note baru) dan Ctrl+G (generate title), lalu tambahkan yang lain
          secara bertahap.
        </p>
      </div>
    </section>
  );
};
