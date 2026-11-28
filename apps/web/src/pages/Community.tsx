/**
 * @file Community leaderboard and social features page.
 *
 * @route /app/leaderboard
 * @access Protected — requires authentication.
 * @exports Community — Default page component showing note-writing streaks, leaderboard rankings, and writing statistics.
 * @see src/api/communityApi.ts for leaderboard data fetching.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ArrowLeft, Trophy, Medal, Target, TrendingUp,
  Flame, BookOpen, Type, Crown, Star, Zap, Clock,
  Calendar, Lock, Sparkles, Check, Home
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { communityApi } from "@/api/communityApi";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { getLevel, getRankTitle, formatValue, RANK_TITLES, XP_SOURCES } from "@/utils/levelUtils";
import { useE2ee } from "@/hooks/useE2ee";
import { fetchCharactersProgress } from "@/lib/challengeCharacters";

// ==========================================
// Types & Interfaces
// ==========================================

interface UserStats {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  total_notes: number;
  total_characters: number;
  total_words: number;
  total_xp: number;
  current_level: number;
  streak_days: number;
  longest_streak: number;
  last_active_at: string;
}

interface Achievement {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon: string;
  category: "milestone" | "streak" | "special" | "social";
  threshold: number;
  xp_reward: number;
  rarity: "common" | "rare" | "epic" | "legendary";
  unlocked: boolean;
  unlocked_at?: string;
}

interface WeeklyChallenge {
  id: string;
  title: string;
  description: string;
  target_type: string;
  target_value: number;
  current_progress: number;
  xp_reward: number;
  starts_at?: string;
  ends_at: string;
  is_active: boolean;
}

interface ProfileAvatarRow {
  avatar_url: string | null;
}

// ==========================================
// Constants
// ==========================================

// RANK_TITLES imported from levelUtils

const RARITY_STYLES: Record<string, string> = {
  common: "bg-gray-100 text-gray-700 border-gray-300 dark:bg-[rgba(156,163,175,0.15)] dark:text-gray-300 dark:border-gray-600",
  rare: "bg-blue-100 text-blue-700 border-blue-300 dark:bg-[rgba(59,130,246,0.15)] dark:text-blue-300 dark:border-blue-700",
  epic: "bg-purple-100 text-purple-700 border-purple-300 dark:bg-[rgba(124,58,237,0.15)] dark:text-purple-300 dark:border-purple-700",
  legendary: "bg-amber-100 text-amber-700 border-amber-300 dark:bg-[rgba(234,179,8,0.15)] dark:text-amber-300 dark:border-amber-700",
};

// Fix 1: Title text contrast in Dark Mode
const RARITY_TITLE_STYLES: Record<string, string> = {
  common: "dark:text-gray-100",
  rare: "dark:text-blue-300",
  epic: "dark:text-violet-300",
  legendary: "dark:text-red-300",
};

// Fix 2: XP Badge readability in Dark Mode - saturated colors with border
const RARITY_BADGE_STYLES: Record<string, string> = {
  common: "bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300 dark:border dark:border-white/20",
  rare: "bg-blue-200 text-blue-700 dark:bg-blue-500 dark:text-white dark:border dark:border-white/20",
  epic: "bg-purple-200 text-purple-700 dark:bg-violet-500 dark:text-white dark:border dark:border-white/20",
  legendary: "bg-amber-200 text-amber-700 dark:bg-yellow-500 dark:text-gray-800 dark:border dark:border-white/20",
};

// Fix 3: Border styles - achieved (solid bright) vs locked (dashed gray)
const RARITY_BORDER_ACHIEVED: Record<string, string> = {
  common: "border-gray-300 dark:border-gray-600",
  rare: "border-blue-300 dark:border-blue-400",
  epic: "border-purple-300 dark:border-violet-400",
  legendary: "border-amber-300 dark:border-yellow-400",
};

const LOCKED_BORDER_STYLE = "border-dashed border-muted-foreground/20 dark:border-gray-600";

// Glow effects for achieved cards in Dark Mode
const RARITY_GLOW_STYLES: Record<string, string> = {
  common: "dark:shadow-[0_0_12px_rgba(156,163,175,0.2)]",
  rare: "dark:shadow-[0_0_12px_rgba(59,130,246,0.2)]",
  epic: "dark:shadow-[0_0_12px_rgba(124,58,237,0.2)]",
  legendary: "dark:shadow-[0_0_12px_rgba(234,179,8,0.2)]",
};

// Fix 6: Icon background circles in Dark Mode
const ICON_CIRCLE_STYLES: Record<string, string> = {
  common: "dark:bg-white/10",
  rare: "dark:bg-blue-500/20",
  epic: "dark:bg-purple-500/20",
  legendary: "dark:bg-yellow-500/20",
};

const ICON_CIRCLE_LOCKED = "dark:bg-gray-700/30";

// ==========================================
// Utility Functions
// ==========================================

// getLevel, getRankTitle, formatValue are imported from levelUtils

function getStatValue(user: UserStats, category: string): number {
  switch (category) {
    case "notes":
      return user.total_notes;
    case "characters":
      return user.total_characters;
    case "streak":
      return user.streak_days;
    default:
      return user.total_xp;
  }
}

function getStatLabel(category: string): string {
  switch (category) {
    case "notes":
      return "catatan";
    case "characters":
      return "karakter";
    case "streak":
      return "hari";
    default:
      return "XP";
  }
}

/**
 * Format a date string to Indonesian locale
 * @param dateString - ISO date string in YYYY-MM-DD format (e.g., "2026-02-16")
 * @returns Formatted Indonesian locale date string (e.g., "Senin, 16 Februari 2026")
 * 
 * Example: "2026-02-16" -> "Senin, 16 Februari 2026"
 */
function formatIndonesianDate(dateString: string): string {
  // Parse date components to avoid timezone issues
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  // Validate that we got a valid date
  if (isNaN(date.getTime())) {
    return dateString; // Fallback to original string if invalid
  }

  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

// ==========================================
// Sub-Components
// ==========================================

// --- Leaderboard Section ---
function LeaderboardSection({
  data,
  category,
  onCategoryChange,
  myUserId,
  loading,
}: {
  data: UserStats[];
  category: string;
  onCategoryChange: (c: string) => void;
  myUserId?: string;
  loading: boolean;
}) {
  const top3 = data.slice(0, 3);
  const rest = data.slice(3);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <Trophy className="h-12 w-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Memuat leaderboard...</p>
        </div>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <Trophy className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-lg font-semibold">Belum ada data leaderboard</p>
          <p className="text-muted-foreground text-sm mt-1">
            Mulai menulis catatan untuk muncul di leaderboard!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Category Filter */}
      <div className="flex gap-2 justify-center flex-wrap">
        {[
          { key: "xp", label: "Total XP", icon: <Zap className="h-3 w-3" /> },
          { key: "notes", label: "Catatan", icon: <BookOpen className="h-3 w-3" /> },
          { key: "characters", label: "Karakter", icon: <Type className="h-3 w-3" /> },
          { key: "streak", label: "Streak", icon: <Flame className="h-3 w-3" /> },
        ].map(({ key, label, icon }) => (
          <Button
            key={key}
            variant={category === key ? "default" : "outline"}
            size="sm"
            onClick={() => onCategoryChange(key)}
            className="gap-1"
          >
            {icon} {label}
          </Button>
        ))}
      </div>

      {/* Podium Top 3 */}
      <div className="flex items-end justify-center gap-4 mt-8 pt-8">
        {/* #2 */}
        {top3[1] && (
          <div className="flex flex-col items-center">
            <Avatar className="w-12 h-12 border-2 border-gray-400">
              <AvatarImage src={top3[1].avatar_url || ''} alt={top3[1].display_name} />
              <AvatarFallback className="bg-gray-200 dark:bg-gray-700 text-lg font-bold">
                {top3[1].display_name?.charAt(0)?.toUpperCase() || "?"}
              </AvatarFallback>
            </Avatar>
            <p className="text-sm font-medium mt-1 truncate max-w-[120px] text-center">{top3[1].display_name}</p>
            <p className="text-xs text-muted-foreground">
              {formatValue(getStatValue(top3[1], category))} {getStatLabel(category)}
            </p>
            <div className="w-20 h-28 bg-linear-to-t from-gray-400 to-gray-300 dark:from-gray-600 dark:to-gray-500 rounded-t-lg flex items-center justify-center mt-2">
              <span className="text-2xl font-bold text-white">2</span>
            </div>
          </div>
        )}

        {/* #1 */}
        {top3[0] && (
          <div className="flex flex-col items-center">
            <Crown className="h-6 w-6 text-yellow-500 mb-1" />
            <Avatar className="w-14 h-14 border-2 border-yellow-400">
              <AvatarImage src={top3[0].avatar_url || ''} alt={top3[0].display_name} />
              <AvatarFallback className="bg-yellow-100 dark:bg-yellow-900/40 text-xl font-bold">
                {top3[0].display_name?.charAt(0)?.toUpperCase() || "?"}
              </AvatarFallback>
            </Avatar>
            <p className="text-sm font-bold mt-1 truncate max-w-[120px] text-center">{top3[0].display_name}</p>
            <p className="text-xs text-muted-foreground">
              {formatValue(getStatValue(top3[0], category))} {getStatLabel(category)}
            </p>
            <div className="w-20 h-36 bg-linear-to-t from-yellow-500 to-amber-400 dark:from-yellow-600 dark:to-amber-500 rounded-t-lg flex items-center justify-center mt-2">
              <span className="text-3xl font-bold text-white">1</span>
            </div>
          </div>
        )}

        {/* #3 */}
        {top3[2] && (
          <div className="flex flex-col items-center">
            <Avatar className="w-12 h-12 border-2 border-orange-400">
              <AvatarImage src={top3[2].avatar_url || ''} alt={top3[2].display_name} />
              <AvatarFallback className="bg-orange-100 dark:bg-orange-900/40 text-lg font-bold">
                {top3[2].display_name?.charAt(0)?.toUpperCase() || "?"}
              </AvatarFallback>
            </Avatar>
            <p className="text-sm font-medium mt-1 truncate max-w-[120px] text-center">{top3[2].display_name}</p>
            <p className="text-xs text-muted-foreground">
              {formatValue(getStatValue(top3[2], category))} {getStatLabel(category)}
            </p>
            <div className="w-20 h-20 bg-linear-to-t from-orange-400 to-orange-300 dark:from-orange-600 dark:to-orange-500 rounded-t-lg flex items-center justify-center mt-2">
              <span className="text-2xl font-bold text-white">3</span>
            </div>
          </div>
        )}
      </div>

      {/* Rank 4+ List */}
      {rest.length > 0 && (
        <Card>
          <CardContent className="pt-4 divide-y divide-border">
            {rest.map((user, i) => (
              <div
                key={user.user_id}
                className={`flex items-center py-3 gap-3 ${user.user_id === myUserId
                  ? "bg-primary/5 -mx-6 px-6 rounded"
                  : ""
                  }`}
              >
                <span className="w-8 text-center font-mono font-bold text-muted-foreground">
                  {i + 4}
                </span>
                <Avatar className="w-8 h-8">
                  <AvatarImage src={user.avatar_url || ''} alt={user.display_name} />
                  <AvatarFallback className="bg-muted text-sm font-bold">
                    {user.display_name?.charAt(0)?.toUpperCase() || "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">
                    {user.display_name}
                    {user.user_id === myUserId && (
                      <Badge variant="outline" className="ml-2 text-xs">
                        Kamu
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Lv.{getLevel(user.total_xp).level} {getRankTitle(getLevel(user.total_xp).level).icon}
                  </p>
                </div>
                <span className="font-mono font-bold text-sm">
                  {formatValue(getStatValue(user, category))}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// --- Achievements Section ---
function AchievementsSection({
  achievements,
  loading,
  userStats,
}: {
  achievements: Achievement[];
  loading: boolean;
  userStats: UserStats | null;
}) {
  // Helper function to get current progress for a locked achievement
  const getAchievementProgress = (achievement: Achievement): { current: number; max: number } => {
    if (!userStats) return { current: 0, max: achievement.threshold };

    const slug = achievement.slug.toLowerCase();

    // Find the matching stat value based on slug prefix
    let current = 0;
    if (slug.startsWith('notes_')) {
      current = userStats.total_notes;
    } else if (slug.startsWith('chars_') || slug.startsWith('characters_')) {
      current = userStats.total_characters;
    } else if (slug.startsWith('words_')) {
      current = userStats.total_words;
    } else if (slug.startsWith('streak_')) {
      current = userStats.streak_days;
    } else if (slug.startsWith('xp_')) {
      current = userStats.total_xp;
    }

    return { current, max: achievement.threshold };
  };
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <Medal className="h-12 w-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Memuat achievements...</p>
        </div>
      </div>
    );
  }

  const grouped = {
    milestone: achievements.filter((a) => a.category === "milestone"),
    streak: achievements.filter((a) => a.category === "streak"),
    special: achievements.filter((a) => a.category === "special"),
    social: achievements.filter((a) => a.category === "social"),
  };

  const categoryLabels: Record<string, { label: string; icon: React.ReactNode }> = {
    milestone: { label: "Pencapaian", icon: <Star className="h-5 w-5 text-yellow-500" /> },
    streak: { label: "Streak Menulis", icon: <Flame className="h-5 w-5 text-orange-500" /> },
    special: { label: "Spesial", icon: <Zap className="h-5 w-5 text-purple-500" /> },
    social: { label: "Sosial", icon: <Sparkles className="h-5 w-5 text-blue-500" /> },
  };

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const totalCount = achievements.length;

  return (
    <div className="space-y-6">
      {/* Summary */}
      <Card className="border-2 border-primary/20">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Achievements Unlocked</p>
              <p className="text-3xl font-bold">
                {unlockedCount} <span className="text-lg text-muted-foreground">/ {totalCount}</span>
              </p>
            </div>
            <div className="w-24">
              <Progress value={totalCount > 0 ? (unlockedCount / totalCount) * 100 : 0} className="h-3" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grouped by Category */}
      {Object.entries(grouped)
        .filter(([, items]) => items.length > 0)
        .map(([category, items]) => {
          const unlockedInCategory = items.filter(a => a.unlocked).length;
          return (
            <Card key={category}>
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  {categoryLabels[category]?.icon}
                  {categoryLabels[category]?.label}
                  <Badge variant="secondary" className="ml-2">
                    {unlockedInCategory}/{items.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {items.map((achievement) => {
                    const progress = achievement.unlocked ? null : getAchievementProgress(achievement);

                    return (
                      <div
                        key={achievement.id}
                        className={`p-4 rounded-lg border-2 text-center transition-all relative ${achievement.unlocked
                          ? `${RARITY_STYLES[achievement.rarity] || RARITY_STYLES.common} ${RARITY_BORDER_ACHIEVED[achievement.rarity] || RARITY_BORDER_ACHIEVED.common} ${RARITY_GLOW_STYLES[achievement.rarity] || RARITY_GLOW_STYLES.common}`
                          : `bg-muted/30 ${LOCKED_BORDER_STYLE} dark:opacity-60`
                          }`}
                      >
                        {achievement.unlocked && (
                          <div className="absolute top-2 right-2">
                            <Badge className="bg-green-500/90 text-white dark:bg-green-600/90 text-xs px-1.5 py-0.5">
                              <Check className="h-3 w-3" />
                            </Badge>
                          </div>
                        )}
                        <div className={`w-12 h-12 mx-auto mb-2 rounded-full flex items-center justify-center ${achievement.unlocked
                          ? ICON_CIRCLE_STYLES[achievement.rarity] || ICON_CIRCLE_STYLES.common
                          : ICON_CIRCLE_LOCKED
                          }`}>
                          <span className="text-3xl">
                            {achievement.unlocked ? achievement.icon : "🔒"}
                          </span>
                        </div>
                        <p className={`font-semibold text-sm ${achievement.unlocked
                          ? RARITY_TITLE_STYLES[achievement.rarity] || RARITY_TITLE_STYLES.common
                          : ""
                          }`}>
                          {achievement.title}
                        </p>
                        <p className={`text-xs mt-1 ${achievement.unlocked
                          ? "text-muted-foreground"
                          : "text-muted-foreground dark:text-gray-400"
                          }`}>
                          {achievement.description}
                        </p>
                        {achievement.unlocked ? (
                          <Badge
                            className={`mt-2 text-xs ${RARITY_BADGE_STYLES[achievement.rarity] || ""}`}
                          >
                            +{achievement.xp_reward} XP
                          </Badge>
                        ) : (
                          <div className="mt-2 space-y-1">
                            <Badge variant="outline" className="text-xs dark:text-gray-400">
                              <Lock className="h-3 w-3 mr-1 dark:text-gray-400" />
                              Locked
                            </Badge>
                            {progress && (
                              <div className="mt-2">
                                <Progress
                                  value={progress.max > 0 ? (Math.min(progress.current, progress.max) / progress.max) * 100 : 0}
                                  className="h-1.5"
                                />
                                <p className="text-xs text-muted-foreground dark:text-gray-300 mt-1">
                                  {progress.current} / {progress.max}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}

      {achievements.length === 0 && (
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <Medal className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-lg font-semibold">Belum ada achievement tersedia</p>
            <p className="text-muted-foreground text-sm mt-1">
              Achievement akan segera hadir. Tetap semangat menulis!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Challenges Section ---
function ChallengesSection({
  challenges,
  loading,
}: {
  challenges: WeeklyChallenge[];
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <Target className="h-12 w-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Memuat challenges...</p>
        </div>
      </div>
    );
  }

  const activeChallenges = challenges.filter((c) => c.is_active);

  if (activeChallenges.length === 0) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <Target className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-lg font-semibold">Tidak ada tantangan aktif</p>
          <p className="text-muted-foreground text-sm mt-1">
            Tantangan baru akan muncul setiap minggu. Nantikan!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-2 border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            Tantangan Minggu Ini
          </CardTitle>
          <CardDescription>Selesaikan tantangan untuk mendapat XP bonus</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {activeChallenges.map((challenge) => {
            const progress = Math.min(
              (challenge.current_progress / challenge.target_value) * 100,
              100
            );
            const isComplete = progress >= 100;
            return (
              <div
                key={challenge.id}
                className={`p-4 rounded-lg border ${isComplete
                  ? "bg-green-50 border-green-300 dark:bg-green-900/20 dark:border-green-700"
                  : "bg-card"
                  }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="font-semibold flex items-center gap-2">
                      {isComplete && "✅"} {challenge.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {challenge.description}
                    </p>
                  </div>
                  <Badge variant={isComplete ? "default" : "outline"}>
                    +{challenge.xp_reward} XP
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  <Progress value={progress} className="flex-1 h-3" />
                  <span className="text-sm font-mono min-w-[80px] text-right">
                    {challenge.current_progress} / {challenge.target_value}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Berakhir{" "}
                  {new Date(challenge.ends_at).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

// --- Progress Section ---
function ProgressSection({
  stats,
  loading,
  heatmapData,
}: {
  stats: UserStats | null;
  loading: boolean;
  heatmapData: { date: string; count: number; level: number }[];
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <TrendingUp className="h-12 w-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Memuat progress...</p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <TrendingUp className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-lg font-semibold">Belum ada data progress</p>
          <p className="text-muted-foreground text-sm mt-1">
            Mulai menulis catatan untuk melihat progress-mu!
          </p>
        </div>
      </div>
    );
  }

  const levelInfo = getLevel(stats.total_xp);
  const rank = getRankTitle(levelInfo.level);
  const nextRank = RANK_TITLES.find((r) => r.minLevel > levelInfo.level);

  return (
    <div className="space-y-6">
      {/* Level & XP Card */}
      <Card className="border-2 border-primary/20">
        <CardContent className="pt-6 text-center">
          <span className="text-6xl block">{rank.icon}</span>
          <h2 className="text-2xl font-bold mt-2">{rank.title}</h2>
          <p className="text-muted-foreground">Level {levelInfo.level}</p>
          <div className="max-w-md mx-auto mt-4">
            <Progress value={levelInfo.progress} className="h-4" />
            <p className="text-sm text-muted-foreground mt-1">
              {levelInfo.xpInLevel} / {levelInfo.xpNeeded} XP menuju Level{" "}
              {levelInfo.level + 1}
            </p>
          </div>
          {nextRank && (
            <p className="text-xs text-muted-foreground mt-2">
              Rank berikutnya: {nextRank.icon} {nextRank.title} (Level{" "}
              {nextRank.minLevel})
            </p>
          )}
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4 text-center">
            <BookOpen className="h-8 w-8 mx-auto text-blue-500 mb-2" />
            <p className="text-2xl font-bold">{stats.total_notes}</p>
            <p className="text-xs text-muted-foreground">Total Catatan</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-center">
            <Type className="h-8 w-8 mx-auto text-green-500 mb-2" />
            <p className="text-2xl font-bold">
              {stats.total_characters >= 1000
                ? `${(stats.total_characters / 1000).toFixed(1)}K`
                : stats.total_characters}
            </p>
            <p className="text-xs text-muted-foreground">Karakter Ditulis</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-center">
            <Flame className="h-8 w-8 mx-auto text-orange-500 mb-2" />
            <p className="text-2xl font-bold">{stats.streak_days}</p>
            <p className="text-xs text-muted-foreground">Hari Streak</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-center">
            <Star className="h-8 w-8 mx-auto text-yellow-500 mb-2" />
            <p className="text-2xl font-bold">{stats.longest_streak}</p>
            <p className="text-xs text-muted-foreground">Streak Terpanjang</p>
          </CardContent>
        </Card>
      </div>

      {/* Writing Heatmap */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" /> Aktivitas Menulis (90 Hari)
          </CardTitle>
          <CardDescription>
            Semakin gelap warnanya, semakin banyak catatan yang ditulis
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TooltipProvider delayDuration={100}>
            <div className="flex flex-wrap gap-1 justify-center">
              {heatmapData.map((day) => {
                const opacityClass = [
                  "bg-muted",
                  "bg-green-200", // Level 1 (Low)
                  "bg-green-400 dark:bg-green-500", // Level 2
                  "bg-green-600", // Level 3
                  "bg-green-800 dark:bg-green-700", // Level 4 (High)
                  "bg-green-900", // Extra High
                ][day.level] || "bg-muted";

                const formattedDate = formatIndonesianDate(day.date);
                const ariaLabel = day.count === 0
                  ? `Tidak ada catatan pada ${formattedDate}`
                  : `${day.count} catatan pada ${formattedDate}`;

                return (
                  <Tooltip key={day.date}>
                    <TooltipTrigger asChild>
                      <div
                        className={`w-3 h-3 rounded-sm cursor-pointer ${opacityClass}`}
                        aria-label={ariaLabel}
                      />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <div className="text-center">
                        <p className="font-medium">
                          {day.count === 0
                            ? "Tidak ada catatan"
                            : `📝 ${day.count} catatan ditulis`}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {formattedDate}
                        </p>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </TooltipProvider>
          <div className="flex items-center justify-end gap-1 mt-3 text-xs text-muted-foreground">
            <span>Sedikit</span>
            <div className="w-3 h-3 rounded-sm bg-muted" />
            <div className="w-3 h-3 rounded-sm bg-green-200" />
            <div className="w-3 h-3 rounded-sm bg-green-400 dark:bg-green-500" />
            <div className="w-3 h-3 rounded-sm bg-green-600" />
            <div className="w-3 h-3 rounded-sm bg-green-800 dark:bg-green-700" />
            <div className="w-3 h-3 rounded-sm bg-green-900" />
            <span>Banyak</span>
          </div>
        </CardContent>
      </Card>

      {/* XP Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-yellow-500" /> Cara Mendapatkan XP
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {XP_SOURCES.map((item) => (
              <div
                key={item.action}
                className="flex items-center justify-between p-3 bg-accent rounded-lg"
              >
                <span className="flex items-center gap-2">
                  <span className="text-lg">{item.icon}</span>
                  <span className="text-sm">{item.action}</span>
                </span>
                <Badge variant="secondary">{item.xp}</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ==========================================
// Main Community Page
// ==========================================

/**
 * Community leaderboard page component.
 *
 * Displays the global note-writing leaderboard, the current user's personal
 * statistics, streaks, and achievements. Users can compare their writing
 * activity against the wider Satset community.
 *
 * @route /app/leaderboard
 * @returns The Community page UI.
 */
const Community = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isLoading: authLoading } = useSupabaseAuth();
  const { dek } = useE2ee();
  const [activeTab, setActiveTab] = useState("leaderboard");
  const [leaderboard, setLeaderboard] = useState<UserStats[]>([]);
  const [myStats, setMyStats] = useState<UserStats | null>(null);
  const [myRank, setMyRank] = useState<number>(0);
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [challenges, setChallenges] = useState<WeeklyChallenge[]>([]);
  const [leaderboardCategory, setLeaderboardCategory] = useState<string>("xp");

  // Split loading states
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [loadingAchievements, setLoadingAchievements] = useState(true);
  const [loadingChallenges, setLoadingChallenges] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(true);

  // Data
  const [heatmapData, setHeatmapData] = useState<{ date: string; count: number; level: number }[]>([]);

  // Concurrent fetch guard for achievements
  const fetchingAchievementsRef = useRef(false);

  // Track previously unlocked achievement IDs for notification
  const previouslyUnlockedIdsRef = useRef<Set<string>>(new Set());

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/leaderboard`;
  const title = "Leaderboard - Satset Note-taking";
  const description = "Leaderboard Satset Note-taking. Lihat ranking penulis, kumpulkan achievement badges, dan selesaikan tantangan menulis mingguan.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  // Fetch current user's avatar from profiles table with fallback to user_metadata
  const fetchMyAvatar = useCallback(async () => {
    if (!user?.id) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('avatar_url')
        .eq('id', user.id)
        .single<ProfileAvatarRow>();

      if (!error && data?.avatar_url) {
        setMyAvatarUrl(data.avatar_url);
      } else if (user.user_metadata?.avatar_url) {
        setMyAvatarUrl(user.user_metadata.avatar_url);
      } else if (user.user_metadata?.picture) {
        setMyAvatarUrl(user.user_metadata.picture);
      }
    } catch {
      if (user.user_metadata?.avatar_url) {
        setMyAvatarUrl(user.user_metadata.avatar_url);
      } else if (user.user_metadata?.picture) {
        setMyAvatarUrl(user.user_metadata.picture);
      }
    }
  }, [user]);

  // Fetch leaderboard data
  const fetchLeaderboard = useCallback(async () => {
    setLoadingLeaderboard(true);
    try {
      const orderColumn = {
        xp: "total_xp",
        notes: "total_notes",
        characters: "total_characters",
        streak: "streak_days",
      }[leaderboardCategory] || "total_xp";

      const { data, error } = await supabase
        .from("user_stats")
        .select("*")
        .order(orderColumn, { ascending: false })
        .order("last_active_at", { ascending: false })
        .limit(50);

      if (error) {
        console.log("[ERROR]", "[Leaderboard] Fetch error:", error);
        toast({
          title: "Gagal memuat leaderboard",
          description: "Terjadi kesalahan saat memuat data leaderboard.",
          variant: "destructive",
        });
        return;
      }

      if (data) {
        const enrichedData = data.map((u: UserStats) => ({
          ...u,
          display_name: u.display_name && u.display_name !== 'Anonymous' ? u.display_name : "Pengguna",
        }));

        setLeaderboard(enrichedData);

        if (user?.id) {
          const myIndex = enrichedData.findIndex(
            (u: UserStats) => u.user_id === user.id
          );

          if (myIndex >= 0) {
            setMyRank(myIndex + 1);
            setMyStats(enrichedData[myIndex]);
          } else {
            const { data: myData, error: myDataError } = await supabase
              .from("user_stats")
              .select("*")
              .eq("user_id", user.id)
              .single();

            if (!myDataError && myData) {
              setMyStats(myData);

              const { count, error: rankError } = await supabase
                .from("user_stats")
                .select("*", { count: 'exact', head: true })
                .or(`${orderColumn}.gt.${myData[orderColumn as keyof UserStats]},and(${orderColumn}.eq.${myData[orderColumn as keyof UserStats]},last_active_at.gt.${myData.last_active_at})`);

              if (!rankError) {
                setMyRank((count || 0) + 1);
              }
            }
          }
        }
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", "[Leaderboard] Unexpected error:", err);
      }
    } finally {
      setLoadingLeaderboard(false);
    }
  }, [leaderboardCategory, user?.id, toast]);

  // Fetch achievements — accepts skipRpc to allow realtime refresh without re-running RPC
  const fetchAchievements = useCallback(async (skipRpc = false) => {
    if (!user?.id) return;

    // Prevent concurrent fetches (race condition guard)
    if (fetchingAchievementsRef.current) return;
    fetchingAchievementsRef.current = true;

    try {
      // Auto-unlock achievements (cached with 5-min cooldown)
      if (!skipRpc) {
        const lastCheck = localStorage.getItem(`lastAchievementCheck_${user.id}`);
        const now = Date.now();
        const COOLDOWN = 5 * 60 * 1000;

        if (!lastCheck || (now - parseInt(lastCheck)) > COOLDOWN) {
          // Set cooldown BEFORE RPC to prevent race condition from realtime re-trigger
          localStorage.setItem(`lastAchievementCheck_${user.id}`, now.toString());
          try {
            await communityApi.checkMyAchievements();
          } catch (rpcErr) {
            // Rollback cooldown if RPC fails so it retries next time
            localStorage.removeItem(`lastAchievementCheck_${user.id}`);
            console.log("[ERROR]", "[Achievements] RPC error:", rpcErr);
          }
        }
      }

      const { data: allAchievements, error: achError } = await supabase
        .from("achievements")
        .select("*")
        .order("category")
        .order("threshold")
        .limit(200);

      if (achError) {
        if (import.meta.env.DEV) {
          console.log("[ERROR]", "[Leaderboard] Achievements fetch error:", achError);
        }
        return;
      }

      const { data: userAchievements, error: uaError } = await supabase
        .from("user_achievements")
        .select("achievement_id, unlocked_at")
        .eq("user_id", user.id);

      if (uaError) {
        if (import.meta.env.DEV) {
          console.log("[ERROR]", "[Leaderboard] User achievements fetch error:", uaError);
        }
        return;
      }

      const unlockedMap = new Map(
        (userAchievements || []).map((ua: { achievement_id: string; unlocked_at: string }) => [
          ua.achievement_id,
          ua.unlocked_at,
        ])
      );

      const merged: Achievement[] = (allAchievements || []).map(
        (a) => ({
          id: a.id,
          slug: a.slug,
          title: a.title,
          description: a.description || "",
          icon: a.icon_name,
          category: a.category as "milestone" | "streak" | "special" | "social",
          threshold: a.threshold || 0,
          xp_reward: a.xp_reward || 0,
          rarity: a.rarity as "common" | "rare" | "epic" | "legendary",
          unlocked: unlockedMap.has(a.id),
          unlocked_at: unlockedMap.get(a.id),
        })
      );

      // Detect newly unlocked achievements
      const currentUnlockedIds = new Set(
        merged.filter(a => a.unlocked).map(a => a.id)
      );

      // Find achievements that are newly unlocked (not in previous set)
      const newlyUnlocked = merged.filter(
        a => a.unlocked && !previouslyUnlockedIdsRef.current.has(a.id)
      );

      // Show toast notification for each newly unlocked achievement
      newlyUnlocked.forEach(achievement => {
        toast({
          title: "🎉 Achievement Unlocked!",
          description: `${achievement.title} - +${achievement.xp_reward} XP`,
        });
      });

      // Update the reference with current unlocked IDs
      previouslyUnlockedIdsRef.current = currentUnlockedIds;

      setAchievements(merged);
    } catch (err) {
      console.log("[ERROR]", "[Leaderboard] Unexpected achievements error:", err);
      toast({
        title: "Gagal memuat achievements",
        description: "Terjadi kesalahan saat memuat data achievement.",
        variant: "destructive",
      });
    } finally {
      fetchingAchievementsRef.current = false;
      setLoadingAchievements(false);
    }
  }, [user?.id, toast]);

  // Fetch heatmap data
  const fetchHeatmap = useCallback(async () => {
    if (!user?.id) return;
    setLoadingProgress(true);

    try {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      const { data, error } = await supabase
        .from('notes')
        .select('created_at')
        .eq('user_id', user.id)
        .gte('created_at', ninetyDaysAgo.toISOString())
        .limit(500);

      if (error) throw error;

      const counts: Record<string, number> = {};
      data.forEach(note => {
        const date = new Date(note.created_at).toISOString().split('T')[0];
        counts[date] = (counts[date] || 0) + 1;
      });

      const days = [];
      const now = new Date();
      for (let i = 89; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split("T")[0];
        const count = counts[dateStr] || 0;

        let level = 0;
        if (count > 0) level = 1;
        if (count >= 3) level = 2;
        if (count >= 6) level = 3;
        if (count >= 10) level = 4;
        if (count >= 15) level = 5;

        days.push({ date: dateStr, count, level });
      }

      setHeatmapData(days);
    } catch (err) {
      console.log("[ERROR]", "[Heatmap] Error fetching heatmap data:", err);
    } finally {
      setLoadingProgress(false);
    }
  }, [user?.id]);

  // Fetch weekly challenges
  const fetchChallenges = useCallback(async () => {
    if (!user?.id) return;
    setLoadingChallenges(true);

    try {
      const { data: challengesData, error } = await supabase
        .from("weekly_challenges")
        .select("*")
        .eq("is_active", true)
        .gte("ends_at", new Date().toISOString())
        .order("ends_at");

      if (error) {
        if (import.meta.env.DEV) {
          console.log("[ERROR]", "[Leaderboard] Challenges fetch error:", error);
        }
        return;
      }

      const challengesWithProgress = await Promise.all(challengesData.map(async (challenge) => {
        let progress = 0;

        // Use starts_at from DB if available, fallback to 7 days before ends_at
        const endDate = new Date(challenge.ends_at);
        const startDate = challenge.starts_at
          ? new Date(challenge.starts_at)
          : new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);

        // DB constraint: target_type IN ('notes_count', 'characters_count', 'streak')
        if (challenge.target_type === 'notes_count') {
          const { count } = await supabase
            .from('notes')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user.id)
            .gte('created_at', startDate.toISOString())
            .lte('created_at', endDate.toISOString());

          progress = count || 0;
        } else if (challenge.target_type === 'characters_count') {
          // Without the DEK only ciphertext is available, and its length is not progress.
          if (dek) {
            progress = await fetchCharactersProgress({
              userId: user.id,
              startIso: startDate.toISOString(),
              endIso: endDate.toISOString(),
              dek,
            });
          }
        } else if (challenge.target_type === 'streak') {
          // Streak: read current streak_days from user_stats
          const { data: statsData } = await supabase
            .from('user_stats')
            .select('streak_days')
            .eq('user_id', user.id)
            .single();

          if (statsData) {
            progress = statsData.streak_days || 0;
          }
        }

        return {
          ...challenge,
          current_progress: progress,
        };
      }));

      setChallenges(challengesWithProgress);
    } catch (err) {
      console.log("[ERROR]", "[Leaderboard] Unexpected challenges error:", err);
      toast({
        title: "Gagal memuat challenges",
        description: "Terjadi kesalahan saat memuat data challenges.",
        variant: "destructive",
      });
    } finally {
      setLoadingChallenges(false);
    }
  }, [user?.id, toast, dek]);

  useEffect(() => {
    if (!user && !authLoading) {
      navigate("/auth", { replace: true });
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    fetchMyAvatar();
  }, [fetchMyAvatar]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  useEffect(() => {
    fetchAchievements();
  }, [fetchAchievements]);

  useEffect(() => {
    fetchChallenges();
  }, [fetchChallenges]);

  useEffect(() => {
    fetchHeatmap();
  }, [fetchHeatmap]);

  // Realtime subscription for updates
  useEffect(() => {
    const channel = supabase
      .channel("community_updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_stats" },
        () => {
          fetchLeaderboard();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_achievements" },
        () => {
          // Skip RPC on realtime — just refresh display data
          fetchAchievements(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "weekly_challenges" },
        () => {
          fetchChallenges();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notes" },
        () => {
          fetchHeatmap();
          fetchChallenges();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchLeaderboard, fetchAchievements, fetchChallenges, fetchHeatmap]);

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="noindex, follow" />

        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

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
            <div className="mb-8">
              <div className="flex items-center gap-2 mb-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/app')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Kembali mencatat
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/app')}
                >
                  <Home className="w-4 h-4 mr-2" />
                  Home
                </Button>
              </div>
              <div>
                <h1 className="text-3xl font-bold flex items-center gap-2">
                  <Trophy className="h-8 w-8 text-primary" />
                  Leaderboard
                </h1>
                <p className="text-muted-foreground">
                  Ranking penulis, achievements, dan tantangan menulis
                </p>
              </div>
            </div>

            {/* Mini Profile Card */}
            {myStats && (
              <Card className="mb-6 border-2 border-primary/20">
                <CardContent className="pt-6">
                  <div className="flex items-center gap-4">
                    <div className="relative">
                      <Avatar className="w-16 h-16 border-2 border-primary">
                        <AvatarImage src={myAvatarUrl || myStats.avatar_url || ''} alt={myStats.display_name} />
                        <AvatarFallback className="bg-primary/10 text-2xl font-bold">
                          {myStats.display_name?.charAt(0)?.toUpperCase() || "?"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold">
                        {getLevel(myStats.total_xp).level}
                      </span>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-bold text-lg">{myStats.display_name}</h2>
                        <Badge variant="secondary">
                          {getRankTitle(getLevel(myStats.total_xp).level).icon}{" "}
                          {getRankTitle(getLevel(myStats.total_xp).level).title}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 md:gap-4 text-sm text-muted-foreground mt-1 flex-wrap">
                        <span>Rank #{myRank}</span>
                        <span className="hidden md:inline">{"•"}</span>
                        <span className="flex items-center gap-1">
                          <Flame className="h-3 w-3 text-orange-500" />
                          {myStats.streak_days} hari streak
                        </span>
                        <span className="hidden md:inline">{"•"}</span>
                        <span>{myStats.total_xp.toLocaleString()} XP</span>
                      </div>
                      {/* XP Progress Bar */}
                      <div className="mt-2">
                        <div className="flex justify-between text-xs text-muted-foreground mb-1">
                          <span>Level {getLevel(myStats.total_xp).level}</span>
                          <span>
                            {getLevel(myStats.total_xp).xpInLevel} /{" "}
                            {getLevel(myStats.total_xp).xpNeeded} XP
                          </span>
                        </div>
                        <Progress
                          value={getLevel(myStats.total_xp).progress}
                          className="h-2"
                        />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Main Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid grid-cols-4 w-full mb-6">
                <TabsTrigger value="leaderboard" className="flex items-center gap-1 text-xs md:text-sm">
                  <Trophy className="h-4 w-4" />
                  <span className="hidden sm:inline">Leaderboard</span>
                  <span className="sm:hidden">Rank</span>
                </TabsTrigger>
                <TabsTrigger value="achievements" className="flex items-center gap-1 text-xs md:text-sm">
                  <Medal className="h-4 w-4" />
                  <span className="hidden sm:inline">Achievements</span>
                  <span className="sm:hidden">Badge</span>
                </TabsTrigger>
                <TabsTrigger value="challenges" className="flex items-center gap-1 text-xs md:text-sm">
                  <Target className="h-4 w-4" />
                  <span className="hidden sm:inline">Challenges</span>
                  <span className="sm:hidden">Tantangan</span>
                </TabsTrigger>
                <TabsTrigger value="progress" className="flex items-center gap-1 text-xs md:text-sm">
                  <TrendingUp className="h-4 w-4" />
                  <span className="hidden sm:inline">My Progress</span>
                  <span className="sm:hidden">Progress</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="leaderboard">
                <LeaderboardSection
                  data={leaderboard}
                  category={leaderboardCategory}
                  onCategoryChange={setLeaderboardCategory}
                  myUserId={user?.id}
                  loading={loadingLeaderboard}
                />
              </TabsContent>

              <TabsContent value="achievements">
                <AchievementsSection
                  achievements={achievements}
                  loading={loadingAchievements}
                  userStats={myStats}
                />
              </TabsContent>

              <TabsContent value="challenges">
                <ChallengesSection
                  challenges={challenges}
                  loading={loadingChallenges}
                />
              </TabsContent>

              <TabsContent value="progress">
                <ProgressSection
                  stats={myStats}
                  loading={loadingProgress}
                  heatmapData={heatmapData}
                />
              </TabsContent>
            </Tabs>

            {/* Back Button */}
            <div className="flex justify-center mt-8">
              <Button onClick={() => navigate("/app")} size="lg">
                Kembali untuk Mencatat
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Community;
