/**
 * @file Writing statistics and analytics dashboard page.
 *
 * @route /app/stats
 * @access Protected — requires authentication.
 * @exports Stats — Default page component visualising the user's note-writing activity over time.
 *
 * Data sources:
 *  - user_stats table: authoritative totals (notes, words, streak, xp, level)
 *  - notes table (labels + timestamp columns only, not encrypted): local frequency stats
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect, useCallback } from "react";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, BarChart3, Download, Flame, Clock, Calendar, Hash, TrendingUp, Award } from "lucide-react";
import { downloadBlob } from "@/lib/pake-utils";

interface DbStats {
  totalNotes: number;
  totalWords: number;
  currentStreak: number;
  totalXp: number;
  currentLevel: number;
}

interface FreqStats {
  topLabels: [string, number][];
  peakHour: string;
  dayMap: Map<number, number>;
}

/**
 * Writing statistics dashboard page component.
 *
 * Metrics sourced entirely from Supabase — no dependency on useSupabaseNotes.
 * Avoids the infinite re-render that was caused by getAllNotesForExport including
 * `notes` in its useCallback deps, which triggered this page's useEffect on every
 * paginated batch load.
 *
 * @route /app/stats
 * @returns The Stats page UI.
 */
const Stats = () => {
  const navigate = useNavigate();
  const { user } = useSupabaseAuth();

  // ── DB-authoritative stats (user_stats table) ────────────────────────────
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [loadingDbStats, setLoadingDbStats] = useState(true);

  // ── Frequency stats (labels + timestamps from notes table) ───────────────
  const [freqStats, setFreqStats] = useState<FreqStats | null>(null);
  const [loadingFreq, setLoadingFreq] = useState(true);

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/stats`;
  const title = "Personal Analytics - Satset Note-taking";
  const description = "Analisis mendalam tentang produktivitas dan pola menulis Anda. Lihat statistik, streak, dan insights writing habits.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  // ── Fetch authoritative totals from user_stats ────────────────────────────
  const fetchDbStats = useCallback(async () => {
    if (!user?.id) return;
    try {
      const { data } = await supabase
        .from("user_stats")
        .select("total_notes, total_words, streak_days, total_xp, current_level")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data) {
        setDbStats({
          totalNotes: data.total_notes ?? 0,
          totalWords: data.total_words ?? 0,
          currentStreak: data.streak_days ?? 0,
          totalXp: data.total_xp ?? 0,
          currentLevel: data.current_level ?? 1,
        });
      } else {
        // user_stats row not created yet — use zero-state
        setDbStats({ totalNotes: 0, totalWords: 0, currentStreak: 0, totalXp: 0, currentLevel: 1 });
      }
    } catch {
      // On error still show zero-state so page doesn't hang
      setDbStats({ totalNotes: 0, totalWords: 0, currentStreak: 0, totalXp: 0, currentLevel: 1 });
    } finally {
      setLoadingDbStats(false);
    }
  }, [user?.id]);

  // ── Fetch labels + timestamps for frequency analysis ─────────────────────
  // NOTE: `labels` is stored as plain JSON array (not encrypted).
  // `timestamp` is a numeric unix ms field used for day/hour frequency.
  const fetchFreqStats = useCallback(async () => {
    if (!user?.id) {
      setFreqStats({ topLabels: [], peakHour: 'N/A', dayMap: new Map() });
      setLoadingFreq(false);
      return;
    }
    try {
      const { data } = await supabase
        .from("notes")
        .select("labels, timestamp")
        .eq("user_id", user.id)
        .order("timestamp", { ascending: false })
        .limit(5000);

      const rows = data ?? [];

      const labelMap = new Map<string, number>();
      const dayMapArray = new Array(7).fill(0);
      const hourMap = new Map<number, number>();

      for (const row of rows) {
        const ts = typeof row.timestamp === 'number' ? row.timestamp : Number(row.timestamp);
        if (!isNaN(ts)) {
          const date = new Date(ts);
          dayMapArray[date.getDay()] += 1;
          const hour = date.getHours();
          hourMap.set(hour, (hourMap.get(hour) || 0) + 1);
        }

        if (Array.isArray(row.labels)) {
          for (const lbl of row.labels as string[]) {
            if (lbl) labelMap.set(lbl, (labelMap.get(lbl) || 0) + 1);
          }
        }
      }

      const topLabels = Array.from(labelMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10) as [string, number][];

      const dominantHour = Array.from(hourMap.entries()).sort((a, b) => b[1] - a[1])[0];
      const peakHour = dominantHour ? `${dominantHour[0]}:00 - ${dominantHour[0] + 1}:00` : 'N/A';

      const dayMap = new Map<number, number>(dayMapArray.map((count, idx) => [idx, count]));

      setFreqStats({ topLabels, peakHour, dayMap });
    } catch {
      setFreqStats({ topLabels: [], peakHour: 'N/A', dayMap: new Map() });
    } finally {
      setLoadingFreq(false);
    }
  }, [user?.id]);

  // ── Initial fetch ─────────────────────────────────────────────────────────
  useEffect(() => {
    fetchDbStats();
    fetchFreqStats();
  }, [fetchDbStats, fetchFreqStats]);

  // ── Realtime subscription on user_stats ──────────────────────────────────
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel("stats_page_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_stats", filter: `user_id=eq.${user.id}` },
        () => { fetchDbStats(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user?.id, fetchDbStats]);

  // ── Export ────────────────────────────────────────────────────────────────
  const exportStats = () => {
    if (!dbStats || !freqStats) return;

    const summary = `
Satset Note-taking - Personal Statistics
Generated: ${new Date().toLocaleDateString('id-ID')}

📊 Overview
- Total Notes: ${dbStats.totalNotes}
- Total Words: ${dbStats.totalWords}
- Current Streak: ${dbStats.currentStreak} days

🏆 Top Labels
${freqStats.topLabels.map((label, i) => `${i + 1}. ${label[0]} (${label[1]} notes)`).join('\n')}

⏰ Peak Writing Hours
${freqStats.peakHour}

📅 Writing Frequency by Day
${Array.from(freqStats.dayMap.entries()).sort((a, b) => a[0] - b[0]).map(([day, count]) => `${dayNames[day]}: ${count} notes`).join('\n')}
    `.trim();

    const blob = new Blob([summary], { type: 'text/plain' });
    const filename = `satset-stats-${new Date().toISOString().split('T')[0]}.txt`;
    downloadBlob(blob, filename);
  };

  const isLoading = loadingDbStats || loadingFreq;

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="noindex, follow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />
      </Helmet>

      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center gap-4 mb-8">
              <div className="flex items-start gap-4 flex-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigate('/app')}
                  className="h-10 w-10 shrink-0 mt-1 md:mt-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
                    <BarChart3 className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                    Personal Analytics
                  </h1>
                  <p className="text-sm md:text-base text-muted-foreground mb-4">
                    Insights tentang produktivitas dan pola menulis Anda
                  </p>
                  {user && (
                    <div className="flex items-center gap-3">
                      <Avatar className="w-10 h-10 border border-primary/20">
                        <AvatarImage src={user.user_metadata?.avatar_url || user.user_metadata?.picture || ''} />
                        <AvatarFallback>{user.email?.charAt(0).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium leading-none">{user.user_metadata?.name || user.user_metadata?.full_name || user.user_metadata?.display_name || 'User'}</p>
                        <p className="text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <Button onClick={exportStats} variant="outline" className="w-full md:w-auto md:self-center ml-0 md:ml-0">
                <Download className="h-4 w-4 mr-2" />
                Export Stats
              </Button>
            </div>

            {/* Loading State */}
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="text-center mb-8">
                  <BarChart3 className="h-12 w-12 text-primary mx-auto mb-4 animate-pulse" />
                  <p className="text-muted-foreground">Mengunduh histori dari database...</p>
                </div>

                {/* Skeleton UI for Stats */}
                <div className="w-full">
                  <div className="grid md:grid-cols-4 gap-4 mb-8">
                    {[1, 2, 3, 4].map((i) => (
                      <Card key={i}>
                        <CardHeader className="pb-2">
                          <Skeleton className="h-4 w-24 mb-1" />
                        </CardHeader>
                        <CardContent>
                          <Skeleton className="h-8 w-16" />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                  <Card className="mb-8">
                    <CardHeader>
                      <Skeleton className="h-6 w-48 mb-2" />
                      <Skeleton className="h-4 w-64" />
                    </CardHeader>
                    <CardContent>
                      <Skeleton className="h-16 w-full rounded-lg" />
                    </CardContent>
                  </Card>
                </div>
              </div>
            ) : (
              <>
                {/* Overview Stats */}
                <div className="grid md:grid-cols-4 gap-4 mb-8">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription>Total Notes</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-3xl font-bold">{dbStats?.totalNotes ?? 0}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription>Total Words</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-3xl font-bold">{(dbStats?.totalWords ?? 0).toLocaleString()}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription>Avg Words/Note</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-3xl font-bold">
                        {dbStats && dbStats.totalNotes > 0
                          ? Math.round(dbStats.totalWords / dbStats.totalNotes)
                          : 0}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription className="flex items-center gap-1">
                        <Flame className="h-4 w-4 text-orange-500" />
                        Current Streak
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-3xl font-bold">{dbStats?.currentStreak ?? 0} days</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Peak Writing Hours */}
                <Card className="mb-8">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="h-5 w-5" />
                      Peak Writing Hours
                    </CardTitle>
                    <CardDescription>Waktu paling produktif untuk menulis</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between p-4 bg-accent rounded-lg">
                        <div>
                          <p className="font-semibold">Most Active Time</p>
                          <p className="text-sm text-muted-foreground">You write most during this hour</p>
                        </div>
                        <Badge variant="secondary" className="text-lg px-4 py-2">
                          {freqStats?.peakHour ?? 'N/A'}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Writing Frequency by Day */}
                <Card className="mb-8">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Calendar className="h-5 w-5" />
                      Writing Frequency by Day
                    </CardTitle>
                    <CardDescription>Pola menulis berdasarkan hari dalam seminggu</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {dayNames.map((day, index) => {
                        const count = freqStats?.dayMap.get(index) || 0;
                        const maxCount = Math.max(...Array.from(freqStats?.dayMap.values() ?? [0]), 1);
                        const percentage = (count / maxCount) * 100;
                        return (
                          <div key={index} className="flex items-center gap-4">
                            <span className="w-12 text-sm font-medium">{day}</span>
                            <div className="flex-1 bg-muted rounded-full h-8 overflow-hidden">
                              <div
                                className="bg-primary h-full flex items-center justify-end pr-2"
                                style={{ width: `${percentage}%` }}
                              >
                                {count > 0 && (
                                  <span className="text-xs font-semibold text-primary-foreground">{count}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Top Labels */}
                <Card className="mb-8">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Hash className="h-5 w-5" />
                      Top Labels & Tags
                    </CardTitle>
                    <CardDescription>Label yang paling sering digunakan</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(freqStats?.topLabels.length ?? 0) > 0 ? (
                      <div className="space-y-3">
                        {freqStats!.topLabels.map(([label, count], index) => (
                          <div key={label} className="flex items-center gap-4">
                            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold text-sm">
                              {index + 1}
                            </div>
                            <Badge variant="secondary" className="text-sm">
                              {label}
                            </Badge>
                            <span className="text-sm text-muted-foreground ml-auto">{count} notes</span>
                            <div className="flex-1 max-w-xs bg-muted rounded-full h-2">
                              <div
                                className="bg-primary h-full rounded-full"
                                style={{ width: `${(dbStats?.totalNotes ?? 0) > 0 ? (count / dbStats!.totalNotes) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Hash className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>Belum ada label yang digunakan</p>
                        <p className="text-sm">Mulai tambahkan label ke notes untuk melihat statistik</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Productivity Insights */}
                <Card className="mb-8 border-2 border-primary/20">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Productivity Insights
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-start gap-3 p-4 bg-accent rounded-lg">
                        <Award className="h-5 w-5 text-primary mt-1" />
                        <div>
                          <p className="font-semibold">Writing Consistency</p>
                          <p className="text-sm text-muted-foreground">
                            {(dbStats?.currentStreak ?? 0) > 0
                              ? `Great job! You've been writing for ${dbStats!.currentStreak} consecutive days.`
                              : 'Start writing daily to build your streak!'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3 p-4 bg-accent rounded-lg">
                        <BarChart3 className="h-5 w-5 text-primary mt-1" />
                        <div>
                          <p className="font-semibold">Average Output</p>
                          <p className="text-sm text-muted-foreground">
                            {(() => {
                              const avg = dbStats && dbStats.totalNotes > 0
                                ? Math.round(dbStats.totalWords / dbStats.totalNotes)
                                : 0;
                              return <>
                                You write an average of {avg} words per note.
                                {avg < 50 && ' Try writing more detailed notes!'}
                                {avg >= 50 && avg < 200 && ' Good balance of brevity and detail.'}
                                {avg >= 200 && ' You write very detailed notes!'}
                              </>;
                            })()}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Back Button */}
                <div className="flex justify-center">
                  <Button onClick={() => navigate('/app')} size="lg">
                    Kembali ke Beranda
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default Stats;
