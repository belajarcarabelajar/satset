/**
 * Global monthly spend cap for note AI.
 *
 * Spend is the real cost from each response's token usage, kept in one user_usage row
 * per calendar month (UTC) under user `__global__`. The /api/db policy makes user_usage
 * read-only and owner-filtered, so no client can read or change this row.
 */
import type { DbPort } from "../db/port";

/** Used when AI_MONTHLY_BUDGET_USD is missing or not a number (owner decision 2026-11-10). */
export const DEFAULT_MONTHLY_BUDGET_USD = 5;

// Claude Haiku 5.5 list price for prompts up to 100K tokens; output includes thinking.
const INPUT_USD_PER_TOKEN = 0.1 / 1_000_000;
const OUTPUT_USD_PER_TOKEN = 0.5 / 1_000_000;

const GLOBAL_USER = "__global__";

export interface TokenUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
}

export function costUsd(usage: TokenUsage | null | undefined): number {
  if (!usage) return 0;
  return (usage.input_tokens ?? 0) * INPUT_USD_PER_TOKEN + (usage.output_tokens ?? 0) * OUTPUT_USD_PER_TOKEN;
}

export function monthlyBudgetUsd(raw: unknown): number {
  const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_MONTHLY_BUDGET_USD;
}

const monthId = (now: Date): string => `ai-cost:${now.toISOString().slice(0, 7)}`;

const startOfNextMonth = (now: Date): string =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();

export async function spentThisMonth(db: DbPort, now = new Date()): Promise<number> {
  const row = await db
    .prepare("SELECT usage_count FROM user_usage WHERE id = ? AND user_id = ?")
    .bind(monthId(now), GLOBAL_USER)
    .first<{ usage_count: number }>();
  return row?.usage_count ?? 0;
}

export async function addSpend(db: DbPort, usd: number, now = new Date()): Promise<void> {
  if (!(usd > 0)) return;
  const id = monthId(now);
  const stamp = now.toISOString();
  await db
    .prepare(
      "INSERT OR IGNORE INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES (?, ?, 'ai_cost_usd', 0, 'monthly', ?, ?, ?)",
    )
    .bind(id, GLOBAL_USER, startOfNextMonth(now), stamp, stamp)
    .run();
  await db
    .prepare("UPDATE user_usage SET usage_count = usage_count + ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .bind(usd, stamp, id, GLOBAL_USER)
    .run();
}
