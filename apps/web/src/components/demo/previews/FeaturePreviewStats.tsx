/**
 * @file FeaturePreviewStats.tsx
 * @description Static, non-interactive preview of the Satset statistics
 * dashboard. Shows mock note-count metric cards and a colour-coded 7-day
 * bar chart visualising daily writing activity.
 *
 * @module components/demo/previews
 */

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Tag, TrendingUp, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Static preview of the statistics dashboard.
 *
 * Renders four metric cards (total notes, top label, weekly count, average
 * word count) and a bar chart of mock daily writing activity for the past
 * 7 days. Not interactive — display only.
 */
const FeaturePreviewStats = () => {
  const dayData = [
    { day: "Sen", notes: 3, height: 30 },
    { day: "Sel", notes: 5, height: 50 },
    { day: "Rab", notes: 2, height: 20 },
    { day: "Kam", notes: 8, height: 80 },
    { day: "Jum", notes: 4, height: 40 },
    { day: "Sab", notes: 6, height: 60 },
    { day: "Min", notes: 1, height: 10 },
  ];

  return (
    <div className="relative rounded-lg border overflow-hidden shadow-lg pointer-events-none select-none">
      <div className="absolute top-2 right-2 z-10">
        <Badge variant="secondary" className="text-xs">
          Statistics Preview
        </Badge>
      </div>
      <div className="bg-background text-foreground min-h-[400px] md:min-h-[500px] p-6 md:p-8">
        {/* Header */}
        <div className="text-center mb-6 md:mb-8">
          <h3 className="text-xl md:text-2xl font-bold mb-2">
            Dashboard Statistik
          </h3>
          <p className="text-sm text-muted-foreground">
            Pantau produktivitas dan kebiasaan menulis Anda
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 md:gap-4 mb-6 md:mb-8">
          {/* Total Notes */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 md:p-4">
              <CardTitle className="text-xs md:text-sm font-medium">
                Total Notes
              </CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-4 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">47</div>
              <p className="text-xs text-muted-foreground">catatan tersimpan</p>
            </CardContent>
          </Card>

          {/* Top Label */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 md:p-4">
              <CardTitle className="text-xs md:text-sm font-medium">
                Label Terbanyak
              </CardTitle>
              <Tag className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-4 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">kerja</div>
              <p className="text-xs text-muted-foreground">12 catatan</p>
            </CardContent>
          </Card>

          {/* Weekly Notes */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 md:p-4">
              <CardTitle className="text-xs md:text-sm font-medium">
                Minggu Ini
              </CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-4 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">8</div>
              <p className="text-xs text-muted-foreground">catatan baru</p>
            </CardContent>
          </Card>

          {/* Average Words */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 md:p-4">
              <CardTitle className="text-xs md:text-sm font-medium">
                Rata-rata Kata
              </CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-4 md:pt-0">
              <div className="text-xl md:text-2xl font-bold">156</div>
              <p className="text-xs text-muted-foreground">kata per note</p>
            </CardContent>
          </Card>
        </div>

        {/* Chart */}
        <Card>
          <CardHeader className="p-3 md:p-4">
            <CardTitle className="text-sm md:text-base">
              Aktivitas Menulis - 7 Hari Terakhir
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0">
            <div className="flex items-end justify-between gap-2 md:gap-3 h-32 md:h-40">
              {dayData.map((item, idx) => (
                <div key={idx} className="flex flex-col items-center gap-2 flex-1">
                  <div className="relative w-full flex items-end justify-center h-full">
                    <div
                      className={cn(
                        "w-full rounded-t-md transition-all",
                        item.notes >= 6 
                          ? "bg-green-500" 
                          : item.notes >= 4 
                          ? "bg-blue-500" 
                          : item.notes >= 2
                          ? "bg-yellow-500"
                          : "bg-muted"
                      )}
                      style={{ height: `${item.height}%` }}
                    >
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-medium">
                        {item.notes}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] md:text-xs text-muted-foreground font-medium">
                    {item.day}
                  </span>
                </div>
              ))}
            </div>
            
            {/* Legend */}
            <div className="flex items-center justify-center gap-4 mt-6 text-xs">
              <div className="flex items-center gap-1.5">
                <div className="h-3 w-3 rounded bg-green-500"></div>
                <span className="text-muted-foreground">Sangat aktif (6+)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-3 w-3 rounded bg-blue-500"></div>
                <span className="text-muted-foreground">Aktif (4-5)</span>
              </div>
              <div className="hidden md:flex items-center gap-1.5">
                <div className="h-3 w-3 rounded bg-yellow-500"></div>
                <span className="text-muted-foreground">Sedang (2-3)</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Annotation */}
        <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium bg-primary/10 px-4 py-3 rounded-lg border border-primary/20">
          <BarChart3 className="h-4 w-4 text-primary" />
          <span>📊 Pantau produktivitas menulis Anda</span>
        </div>
      </div>
    </div>
  );
};

export default FeaturePreviewStats;
