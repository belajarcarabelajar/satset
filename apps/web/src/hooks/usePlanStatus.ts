import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";

export interface PlanStatus {
  creator: boolean;
  /** Ids of the creator-owned teams the caller owns or belongs to. */
  creatorTeamIds: string[];
  tier: string | null;
  isLoading: boolean;
}

interface Answer {
  tier: string;
  creator: boolean;
  creatorTeamIds: string[];
}

// The user id is part of the key, so a shared device never shows one account another's flags.
const cacheKey = (userId: string) => `satset-plan-status:${userId}`;

const isIdList = (value: unknown): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string");

/** A plan-status answer; `legacy` accepts a cached entry from before creatorTeamIds, read as no teams. */
function asAnswer(value: unknown, legacy = false): Answer | null {
  if (typeof value !== "object" || value === null) return null;
  const { tier, creator, creatorTeamIds } = value as Record<string, unknown>;
  if (typeof tier !== "string" || typeof creator !== "boolean") return null;
  if (isIdList(creatorTeamIds)) return { tier, creator, creatorTeamIds };
  return legacy && creatorTeamIds === undefined ? { tier, creator, creatorTeamIds: [] } : null;
}

function readCache(userId: string): Answer | null {
  try {
    return asAnswer(JSON.parse(localStorage.getItem(cacheKey(userId)) ?? "null"), true);
  } catch {
    return null;
  }
}

function writeCache(userId: string, answer: Answer): void {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify({ ...answer, at: Date.now() }));
  } catch {
    // Storage full or blocked: the answer still holds for this session.
  }
}

/**
 * The caller's tier and creator flags as the server sees them (POST /api/functions/plan-status).
 * The last good answer is kept per user, so the app keeps it offline; with no answer at all
 * the creator flags are false.
 */
export function usePlanStatus(): PlanStatus {
  const { user } = useSupabaseAuth();
  const userId = user?.id ?? null;

  const query = useQuery({
    queryKey: ["plan-status", userId],
    queryFn: async (): Promise<Answer> => {
      const { data, error } = await supabase.functions.invoke("plan-status");
      if (error) throw new Error(error.message);
      const answer = asAnswer(data);
      if (!answer) throw new Error("Unexpected plan-status answer");
      if (userId) writeCache(userId, answer);
      return answer;
    },
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  const answer = query.data ?? (userId ? readCache(userId) : null);
  return {
    creator: answer?.creator ?? false,
    creatorTeamIds: answer?.creatorTeamIds ?? [],
    tier: answer?.tier ?? null,
    // A paused query (offline) is not loading, so a page gated on this flag never waits forever.
    isLoading: !answer && query.isLoading,
  };
}
