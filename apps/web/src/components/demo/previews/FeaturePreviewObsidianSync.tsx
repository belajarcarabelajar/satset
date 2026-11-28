/**
 * @file FeaturePreviewObsidianSync.tsx
 * @description Static, non-interactive preview of the Obsidian bidirectional
 * sync feature. Shows an animated connection indicator between Obsidian and
 * Satset icons, and a list of mock synced Markdown files.
 *
 * @module components/demo/previews
 */

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, FileText, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Static preview illustrating the Obsidian vault sync feature.
 *
 * Renders a connection diagram with spinning `RefreshCw` icon between the
 * Obsidian gem emoji and the Satset logo, plus a card listing mock synced
 * `.md` files. Not interactive — display only.
 */
const FeaturePreviewObsidianSync = () => {
  const syncedFiles = [
    { name: "Daily Notes.md", size: "2.3 KB", synced: true },
    { name: "Proyek Besar.md", size: "5.7 KB", synced: true },
    { name: "Reading List.md", size: "1.8 KB", synced: true },
    { name: "Ideas & Brainstorm.md", size: "3.2 KB", synced: true },
  ];

  return (
    <div className="relative rounded-lg border overflow-hidden shadow-lg pointer-events-none select-none">
      <div className="absolute top-2 right-2 z-10">
        <Badge variant="secondary" className="text-[10px] md:text-xs opacity-90 backdrop-blur-xs">
          Obsidian Sync Preview
        </Badge>
      </div>
      <div className="bg-background text-foreground min-h-[400px] md:min-h-[500px] p-4 md:p-8 pt-10 md:pt-8">
        {/* Header */}
        <div className="text-center mb-6 md:mb-12">
          <h3 className="text-lg md:text-2xl font-bold mb-2">
            Sinkronisasi Obsidian Vault
          </h3>
          <p className="text-xs md:text-sm text-muted-foreground px-2">
            Sinkronkan catatan antara Obsidian dan Satset secara otomatis
          </p>
        </div>

        {/* Sync Visualization */}
        <div className="flex items-center justify-center gap-2 md:gap-8 mb-8 md:mb-12">
          {/* Obsidian Icon */}
          <div className="flex flex-col items-center gap-2 md:gap-3">
            <div className="h-12 w-12 md:h-20 md:w-20 rounded-xl md:rounded-2xl bg-purple-500/10 border-2 border-purple-500/30 flex items-center justify-center">
              <span className="text-2xl md:text-4xl">💎</span>
            </div>
            <span className="text-xs md:text-sm font-medium">Obsidian</span>
          </div>

          {/* Connection Arrow */}
          <div className="flex flex-col items-center gap-1 md:gap-2">
            <div className="flex items-center gap-1 md:gap-2">
              <div className="h-0.5 w-6 md:w-20 bg-linear-to-r from-purple-500 to-primary"></div>
              <RefreshCw className="h-4 w-4 md:h-5 md:w-5 text-primary animate-spin" style={{ animationDuration: '3s' }} />
              <div className="h-0.5 w-6 md:w-20 bg-linear-to-r from-primary to-purple-500"></div>
            </div>
            <div className="flex items-center gap-1 bg-green-500/10 px-2 py-0.5 md:px-3 md:py-1 rounded-full border border-green-500/30">
              <div className="h-1.5 w-1.5 md:h-2 md:w-2 rounded-full bg-green-500"></div>
              <span className="text-[10px] md:text-xs font-medium text-green-700 dark:text-green-400">
                Connected
              </span>
            </div>
          </div>

          {/* Satset Icon */}
          <div className="flex flex-col items-center gap-2 md:gap-3">
            <div className="h-12 w-12 md:h-20 md:w-20 rounded-xl md:rounded-2xl bg-primary/10 border-2 border-primary/30 flex items-center justify-center">
              <FileText className="h-6 w-6 md:h-8 md:w-8 md:h-10 md:w-10 text-primary" />
            </div>
            <span className="text-xs md:text-sm font-medium">Satset</span>
          </div>
        </div>

        {/* Synced Files List */}
        <Card className="border-2">
          <CardContent className="p-4 md:p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-semibold text-sm md:text-base">File Tersinkron</h4>
              <Badge variant="outline" className="text-xs">
                {syncedFiles.length} file
              </Badge>
            </div>
            <div className="space-y-2">
              {syncedFiles.map((file, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "flex items-center gap-3 p-2.5 md:p-3 rounded-lg border bg-muted/30",
                    "transition-colors hover:bg-muted/50"
                  )}
                >
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{file.size}</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t text-center">
              <p className="text-xs text-muted-foreground">
                Terakhir sync: <span className="font-medium">2 menit yang lalu</span>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Annotation */}
        <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium bg-primary/10 px-4 py-3 rounded-lg border border-primary/20">
          <span>🔗 Sinkronisasi vault Obsidian ke Satset</span>
        </div>
      </div>
    </div>
  );
};

export default FeaturePreviewObsidianSync;
