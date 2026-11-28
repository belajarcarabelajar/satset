/**
 * @file TableOfContents.tsx
 * @description Sticky table-of-contents sidebar for the beginner guide page.
 * Dynamically generates navigation items from `guideSections` plus fixed
 * entries for Quick Start, Keyboard Shortcuts, Tips & Tricks, and FAQ.
 * Highlights the active section using an `IntersectionObserver`.
 * Only visible on large screens (`hidden lg:block`).
 *
 * Exported: {@link TableOfContents}
 *
 * @module components/guide
 */

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { guideSections } from "@/lib/guideContent";
import {
  Rocket,
  Keyboard,
  Lightbulb,
  HelpCircle,
  type LucideIcon,
} from "lucide-react";

/** A single navigation item in the table of contents. */
interface TOCItem {
  id: string;
  title: string;
  icon: LucideIcon;
}

/** Dynamically generated TOC items from guide content */
const tocItems: TOCItem[] = [
  { id: "quick-start", title: "Mulai Cepat", icon: Rocket },
  ...guideSections.map((section) => ({
    id: section.id,
    title: section.title,
    icon: section.icon,
  })),
  { id: "keyboard-shortcuts", title: "Keyboard Shortcuts", icon: Keyboard },
  { id: "tips-tricks", title: "Tips & Trik", icon: Lightbulb },
  { id: "faq", title: "FAQ", icon: HelpCircle },
];

/**
 * Sticky table-of-contents sidebar for the beginner guide.
 *
 * Uses `IntersectionObserver` to track which section is currently in the
 * viewport (with a `-20% / -35%` rootMargin) and highlights the corresponding
 * TOC button. Clicking a button smoothly scrolls to that section.
 *
 * Only rendered on large (`lg:`) screens.
 */
export const TableOfContents = () => {
  const [activeId, setActiveId] = useState<string>("quick-start");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      {
        rootMargin: "-20% 0px -35% 0px",
      }
    );

    // Observe all individual sections including each guide section
    const sectionIds = [
      "quick-start",
      ...guideSections.map((s) => s.id),
      "keyboard-shortcuts",
      "tips-tricks",
      "faq",
    ];
    sectionIds.forEach((id) => {
      const element = document.getElementById(id);
      if (element) {
        observer.observe(element);
      }
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <Card className="sticky top-24 p-3 hidden lg:block">
      <h3 className="font-semibold mb-3 text-sm uppercase tracking-wide text-foreground/60 dark:text-foreground/70">
        Daftar Isi
      </h3>
      <ScrollArea className="h-[calc(100vh-200px)]">
        <nav className="space-y-0.5">
          {tocItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeId === item.id;
            return (
              <button
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                className={cn(
                  "w-full text-left px-2 py-1.5 rounded-md text-sm transition-colors flex items-center gap-2",
                  isActive
                    ? "bg-primary text-primary-foreground font-medium"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.title}</span>
              </button>
            );
          })}
        </nav>
      </ScrollArea>
    </Card>
  );
};
