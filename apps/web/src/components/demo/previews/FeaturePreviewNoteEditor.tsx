/**
 * @file FeaturePreviewNoteEditor.tsx
 * @description Static, non-interactive preview of the Satset note editor with
 * AI title and label generation buttons highlighted. Used on the demo/landing
 * page to show off the editor UI and AI-assist features.
 *
 * @module components/demo/previews
 */

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bold, Italic, Underline, List, Quote, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Static preview of the note editor with highlighted AI features.
 *
 * Shows a sample note with rich-text content, a formatting toolbar, and
 * attention-grabbing yellow-highlighted "AI Judul" and "AI Label" buttons
 * with an annotation banner beneath. Not interactive — display only.
 */
const FeaturePreviewNoteEditor = () => {
  return (
    <div className="relative rounded-lg border overflow-hidden shadow-lg pointer-events-none select-none">
      <div className="absolute top-2 right-2 z-10">
        <Badge variant="secondary" className="text-xs">
          Note Editor Preview
        </Badge>
      </div>
      <div className="bg-background text-foreground min-h-[400px] md:min-h-[500px]">
        {/* Title Section */}
        <div className="border-b p-4 md:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              className="flex-1 bg-transparent border-none outline-hidden font-semibold text-lg md:text-2xl"
              value="Ringkasan Materi Belajar React"
              readOnly
            />
            {/* AI Generate Title Button with Highlight */}
            <Button
              size="sm"
              variant="outline"
              className={cn(
                "flex items-center gap-1.5 text-xs",
                "ring-2 ring-yellow-400/50 shadow-lg shadow-yellow-400/20",
                "border-yellow-400/50 bg-yellow-50 dark:bg-yellow-950/20"
              )}
            >
              <Sparkles className="h-3.5 w-3.5 text-yellow-600 dark:text-yellow-400" />
              <span className="hidden md:inline">AI Judul</span>
            </Button>
          </div>

          {/* Labels with AI Generate Button */}
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="text-xs px-2 py-0.5">
              teknologi
            </Badge>
            <Badge variant="outline" className="text-xs px-2 py-0.5">
              belajar
            </Badge>
            <Badge variant="outline" className="text-xs px-2 py-0.5">
              react
            </Badge>
            {/* AI Generate Labels Button with Highlight */}
            <Button
              size="sm"
              variant="outline"
              className={cn(
                "flex items-center gap-1.5 text-xs h-6",
                "ring-2 ring-yellow-400/50 shadow-lg shadow-yellow-400/20",
                "border-yellow-400/50 bg-yellow-50 dark:bg-yellow-950/20"
              )}
            >
              <Sparkles className="h-3.5 w-3.5 text-yellow-600 dark:text-yellow-400" />
              <span className="hidden md:inline">AI Label</span>
            </Button>
          </div>

          {/* Annotation for AI Features */}
          <div className="flex items-center gap-2 text-xs text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-950/30 px-3 py-2 rounded-md border border-yellow-200 dark:border-yellow-800">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="font-medium">✨ AI bantu generate judul & label otomatis</span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="border-b p-2 md:p-3 flex items-center gap-1 bg-muted/20">
          <Button size="icon" variant="ghost" className="h-8 w-8">
            <Bold className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8">
            <Italic className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8">
            <Underline className="h-4 w-4" />
          </Button>
          <div className="h-6 w-px bg-border mx-1" />
          <Button size="icon" variant="ghost" className="h-8 w-8">
            <List className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8">
            <Quote className="h-4 w-4" />
          </Button>
        </div>

        {/* Content Area */}
        <div className="p-4 md:p-6">
          <div className="text-sm md:text-base leading-relaxed space-y-4">
            <p>
              React adalah library JavaScript untuk membangun user interface yang interaktif.
            </p>

            <p className="font-semibold">Konsep Penting:</p>

            <ul className="space-y-2 ml-4 list-disc">
              <li>
                <strong>Components</strong> - Building blocks dari aplikasi React
              </li>
              <li>
                <strong>Props</strong> - Data yang dikirim ke component
              </li>
              <li>
                <strong>State</strong> - Data internal yang bisa berubah
              </li>
              <li>
                <strong>Hooks</strong> - Fungsi khusus untuk menggunakan fitur React (useState, useEffect, dll)
              </li>
            </ul>

            <blockquote className="border-l-4 border-primary pl-4 italic text-muted-foreground">
              "React membuat pembuatan UI yang kompleks menjadi lebih mudah dengan pendekatan component-based."
            </blockquote>

            <p>
              Dengan React, kita bisa membuat aplikasi web yang fast, scalable, dan mudah di-maintain.
            </p>
          </div>
        </div>

        {/* Footer Stats */}
        <div className="border-t p-3 md:p-4 flex items-center justify-between text-xs text-muted-foreground bg-muted/20">
          <div className="flex items-center gap-3">
            <span>487 karakter</span>
            <span>•</span>
            <span>78 kata</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-1.5 w-1.5 rounded-full bg-green-500"></div>
            <span>Tersimpan otomatis</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FeaturePreviewNoteEditor;
