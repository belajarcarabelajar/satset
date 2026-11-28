/**
 * @file FeaturePreviewDashboard.tsx
 * @description Static, non-interactive preview of the main Satset dashboard.
 * Shows a mock sidebar with a note list and a mock editor area with sample
 * content to illustrate the full app UI on the demo/landing page.
 *
 * @module components/demo/previews
 */

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, User, FileText, Pin, Bold, Italic, List } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Static preview of the Satset dashboard layout.
 *
 * Renders a two-panel mock UI: a sidebar with pinned/recent notes and labels,
 * and a main editor with a rich-text toolbar, sample content, and a status
 * footer. Not interactive — display only.
 */
const FeaturePreviewDashboard = () => {
  const notes = [
    {
      title: "Rencana Proyek Q1 2026",
      preview: "Outline proyek besar untuk kuartal pertama...",
      labels: ["kerja", "proyek"],
      pinned: true,
    },
    {
      title: "Catatan Rapat Tim",
      preview: "Meeting notes dari diskusi tim kemarin...",
      labels: ["rapat"],
      pinned: false,
    },
    {
      title: "Ide Konten Blog",
      preview: "Beberapa ide menarik untuk artikel blog...",
      labels: ["pribadi", "ide"],
      pinned: false,
    },
    {
      title: "Daftar Belanja Mingguan",
      preview: "Kebutuhan groceries minggu ini...",
      labels: ["pribadi"],
      pinned: false,
    },
  ];

  return (
    <div className="relative rounded-lg border overflow-hidden shadow-lg pointer-events-none select-none">
      <div className="absolute top-2 right-2 z-10">
        <Badge variant="secondary" className="text-xs">
          Dashboard Preview
        </Badge>
      </div>
      <div className="flex flex-col md:flex-row h-[600px] md:h-[500px] bg-background text-foreground text-xs md:text-sm">
        {/* Sidebar */}
        <div className="w-full h-48 md:h-auto md:w-64 border-b md:border-b-0 md:border-r bg-muted/30 flex flex-col">
          {/* Header */}
          <div className="p-3 border-b space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm md:text-base">Satset</h2>
              <User className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex items-center gap-2 px-2 py-1.5 rounded-md border bg-background/50">
              <Search className="h-3 w-3 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Cari catatan...</span>
            </div>
          </div>

          {/* Notes List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {notes.map((note, idx) => (
              <div
                key={idx}
                className={cn(
                  "p-2 md:p-2.5 rounded-md border transition-colors",
                  idx === 0 ? "bg-primary/10 border-primary/30" : "bg-background hover:bg-muted/50"
                )}
              >
                <div className="flex items-start gap-1.5 mb-1">
                  {note.pinned && <Pin className="h-3 w-3 text-primary shrink-0 mt-0.5" />}
                  <h3 className="font-medium text-xs md:text-sm line-clamp-1 flex-1">
                    {note.title}
                  </h3>
                </div>
                <p className="text-[10px] md:text-xs text-muted-foreground line-clamp-2 mb-1.5">
                  {note.preview}
                </p>
                <div className="flex flex-wrap gap-1">
                  {note.labels.map((label) => (
                    <Badge
                      key={label}
                      variant="outline"
                      className="text-[9px] md:text-[10px] px-1 py-0 h-4"
                    >
                      {label}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* New Note Button */}
          <div className="p-2 border-t">
            <Button size="sm" className="w-full text-xs" variant="default">
              <FileText className="h-3 w-3 mr-1.5" />
              Buat Note Baru
            </Button>
          </div>
        </div>

        {/* Editor Area */}
        <div className="flex-1 flex flex-col">
          {/* Editor Header */}
          <div className="border-b p-3 md:p-4">
            <input
              type="text"
              className="w-full bg-transparent border-none outline-hidden font-semibold text-sm md:text-lg"
              value="Rencana Proyek Q1 2026"
              readOnly
            />
            <div className="flex flex-wrap gap-1 mt-2">
              <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                kerja
              </Badge>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                proyek
              </Badge>
            </div>
          </div>

          {/* Toolbar */}
          <div className="border-b p-2 md:p-3 flex items-center gap-1.5 bg-muted/20">
            <Button size="icon" variant="ghost" className="h-7 w-7">
              <Bold className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7">
              <Italic className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7">
              <List className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Content Area */}
          <div className="flex-1 p-3 md:p-4 overflow-y-auto">
            <div className="text-xs md:text-sm leading-relaxed text-muted-foreground">
              <p className="mb-3">
                Outline proyek besar untuk kuartal pertama tahun 2026:
              </p>
              <p className="mb-2">• Fase 1: Riset dan analisis pasar</p>
              <p className="mb-2">• Fase 2: Desain dan prototyping</p>
              <p className="mb-2">• Fase 3: Development dan testing</p>
              <p className="mb-2">• Fase 4: Launch dan evaluasi</p>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t p-2 md:p-3 flex items-center justify-between text-[10px] md:text-xs text-muted-foreground bg-muted/20">
            <div className="flex items-center gap-3">
              <span>152 karakter</span>
              <span>•</span>
              <span>32 kata</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-1.5 w-1.5 rounded-full bg-green-500"></div>
              <span>Tersimpan otomatis</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FeaturePreviewDashboard;
