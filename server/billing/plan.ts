// The caller's plan as the server sees it, and the Free plan's note limit.
import type { DbPort } from "../db/port";
import { PolicyError } from "../policy/types";

export const FREE_NOTE_LIMIT = 50;
export const NOTE_LIMIT_MESSAGE = `Paket Free maksimal ${FREE_NOTE_LIMIT} catatan. Silakan upgrade plan Anda untuk menambah catatan tanpa batas.`;

/**
 * True when `userId` is the account named by the CREATOR_USER_ID secret. An unset or
 * blank secret names nobody, so a deployment without it has no creator.
 */
export function isCreator(userId: string, creatorId: string | undefined): boolean {
  const id = creatorId?.trim();
  return !!id && userId === id;
}

/**
 * The caller's plan: the latest active or trialing subscription, the creator
 * account counted as Team, and "free" when there is none or the read fails.
 */
export async function getPlanTier(db: DbPort, userId: string, creatorId?: string): Promise<string> {
  if (isCreator(userId, creatorId)) return "team";
  try {
    const sub = await db
      .prepare("SELECT plan_tier FROM subscriptions WHERE user_id = ? AND status IN ('active', 'trialing') ORDER BY created_at DESC LIMIT 1")
      .bind(userId)
      .first<{ plan_tier: string }>();
    return sub?.plan_tier || "free";
  } catch {
    return "free";
  }
}

/**
 * Plan for the note limit only. Paused and past_due rows keep their paid tier here, the same
 * statuses the web client reads (useSubscription), so the server never refuses a note the
 * client lets a paying user create. AI quotas keep using getPlanTier.
 */
export async function isFreePlan(db: DbPort, userId: string, creatorId?: string): Promise<boolean> {
  if (isCreator(userId, creatorId)) return false;
  const sub = await db
    .prepare(
      "SELECT plan_tier FROM subscriptions WHERE user_id = ? AND status IN ('active', 'trialing', 'paused', 'past_due') ORDER BY created_at DESC LIMIT 1",
    )
    .bind(userId)
    .first<{ plan_tier: string }>();
  return (sub?.plan_tier || "free") === "free";
}

/** True when `adding` more notes would take a Free account past the limit. */
export async function overNoteLimit(db: DbPort, userId: string, adding: number, creatorId?: string): Promise<boolean> {
  if (adding <= 0) return false;
  if (!(await isFreePlan(db, userId, creatorId))) return false;
  const row = await db.prepare("SELECT COUNT(*) AS cnt FROM notes WHERE user_id = ?").bind(userId).first<{ cnt: number }>();
  return (row?.cnt ?? 0) + adding > FREE_NOTE_LIMIT;
}

export async function assertNoteLimit(db: DbPort, userId: string, adding: number, creatorId?: string): Promise<void> {
  if (await overNoteLimit(db, userId, adding, creatorId)) throw new PolicyError(403, "note_limit", NOTE_LIMIT_MESSAGE);
}

export interface PlanStatus {
  tier: string;
  creator: boolean;
  /** Ids of the creator-owned teams the caller owns or belongs to; a user can be in several teams. */
  creatorTeamIds: string[];
}

/** What the web client needs to know about the caller's plan; a failed team read counts as no team. */
export async function planStatus(db: DbPort, userId: string, creatorId?: string): Promise<PlanStatus> {
  const creator = isCreator(userId, creatorId);
  const tier = await getPlanTier(db, userId, creatorId);
  let creatorTeamIds: string[] = [];
  if (creatorId?.trim()) {
    try {
      const { results } = await db
        .prepare(
          "SELECT DISTINCT t.id FROM teams t WHERE t.owner_id = ? AND (t.owner_id = ? OR EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = t.id AND m.user_id = ?))",
        )
        .bind(creatorId.trim(), userId, userId)
        .all<{ id: string }>();
      creatorTeamIds = results.map((row) => row.id);
    } catch {
      creatorTeamIds = [];
    }
  }
  return { tier, creator, creatorTeamIds };
}
