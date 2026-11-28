import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { prodWithPendingSqlite } from "./d1Sqlite";
import { NOTE, USER_ID, callAi, message, stubAnthropic, usage, type Tokens } from "./aiHarness";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

// Haiku 5.5 list price for prompts up to 100K tokens (claude-api skill, shared/models.md):
// $0.10 per million input tokens, $0.50 per million output tokens (thinking included).
const SEVENTY_CENTS: Tokens = { input_tokens: 2_000_000, output_tokens: 1_000_000 };
const TWO_FIFTY: Tokens = { input_tokens: 0, output_tokens: 5_000_000 };
const ONE_DOLLAR: Tokens = { input_tokens: 0, output_tokens: 2_000_000 };

const TITLE = { content: NOTE, type: "title" };

/** The budget row is one per calendar month (UTC). */
const currentMonthId = (): string => `ai-cost:${new Date().toISOString().slice(0, 7)}`;

function spentThisMonth(sqlite: Database): number | null {
  const row = sqlite
    .query("SELECT usage_count FROM user_usage WHERE id = ? AND user_id = '__global__' AND metric_name = 'ai_cost_usd'")
    .get(currentMonthId()) as { usage_count: number } | null;
  return row?.usage_count ?? null;
}

describe("monthly AI budget", () => {
  it("adds the real token cost of each call to this month's total", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message("Rapat Mingguan", "end_turn", SEVENTY_CENTS));

    const res = await callAi(sqlite, TITLE);

    expect(res.status).toBe(200);
    expect(spentThisMonth(sqlite)).toBeCloseTo(0.7, 6);
  });

  it("refuses with 503 ai_budget_exhausted before calling the API once the budget is used, and refunds the quota", async () => {
    const sqlite = prodWithPendingSqlite();
    const env = { AI_MONTHLY_BUDGET_USD: "1" };
    const calls = stubAnthropic(message("Rapat Mingguan", "end_turn", SEVENTY_CENTS));

    expect((await callAi(sqlite, TITLE, env)).status).toBe(200); // spent 0.70
    expect((await callAi(sqlite, TITLE, env)).status).toBe(200); // 0.70 < 1, spent 1.40
    const res = await callAi(sqlite, TITLE, env);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_budget_exhausted" });
    expect(calls).toHaveLength(2);
    expect(usage(sqlite, "ai_title")).toBe(2);
  });

  for (const [label, env] of [
    ["missing", {}],
    ["not a number", { AI_MONTHLY_BUDGET_USD: "lots" }],
  ] as const) {
    it(`uses a $5 budget when AI_MONTHLY_BUDGET_USD is ${label}`, async () => {
      const sqlite = prodWithPendingSqlite();
      stubAnthropic(message("Rapat Mingguan", "end_turn", TWO_FIFTY));

      expect((await callAi(sqlite, TITLE, env)).status).toBe(200); // spent 2.50
      expect((await callAi(sqlite, TITLE, env)).status).toBe(200); // spent 5.00
      const res = await callAi(sqlite, TITLE, env);

      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_budget_exhausted" });
    });
  }

  it("counts the cost of a refused call that still used tokens", async () => {
    const sqlite = prodWithPendingSqlite();
    const env = { AI_MONTHLY_BUDGET_USD: "1" };
    stubAnthropic(message("", "refusal", ONE_DOLLAR));

    expect((await callAi(sqlite, TITLE, env)).status).toBe(502);
    const res = await callAi(sqlite, TITLE, env);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_budget_exhausted" });
  });

  it("starts each month from zero", async () => {
    const sqlite = prodWithPendingSqlite();
    sqlite
      .query(
        "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES ('ai-cost:2000-01', '__global__', 'ai_cost_usd', 999, 'monthly', '2000-02-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z', '2000-01-31T00:00:00.000Z')",
      )
      .run();
    stubAnthropic(message("Rapat Mingguan", "end_turn", SEVENTY_CENTS));

    const res = await callAi(sqlite, TITLE, { AI_MONTHLY_BUDGET_USD: "1" });

    expect(res.status).toBe(200);
    expect(spentThisMonth(sqlite)).toBeCloseTo(0.7, 6);
  });
});

describe("plan caps for title and labels", () => {
  for (const [type, metric] of [
    ["title", "ai_title"],
    ["labels", "ai_labels"],
  ] as const) {
    it(`caps a team plan at 100 ${type} generations per day`, async () => {
      const sqlite = prodWithPendingSqlite();
      sqlite
        .query(
          "INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES ('sub-team', ?, 'team', 'active', '2026-01-01T00:00:00.000Z', 'live')",
        )
        .run(USER_ID);
      sqlite
        .query(
          "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES ('used-today', ?, ?, 100, 'daily', '2999-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
        )
        .run(USER_ID, metric);
      const calls = stubAnthropic(message(type === "labels" ? JSON.stringify({ labels: ["rapat"] }) : "Rapat"));

      const res = await callAi(sqlite, { content: NOTE, type });

      expect(res.status).toBe(403);
      expect(calls).toHaveLength(0);
    });
  }
});

describe("max_tokens per action", () => {
  for (const [type, expected] of [
    ["title", 4000],
    ["labels", 4000],
    ["summarizer", 4000],
    ["writing_assistant", 16000],
  ] as const) {
    it(`sends max_tokens ${expected} for ${type}`, async () => {
      const sqlite = prodWithPendingSqlite();
      const calls = stubAnthropic(message(type === "labels" ? JSON.stringify({ labels: ["rapat"] }) : "Rapat"));

      expect((await callAi(sqlite, { content: NOTE, type })).status).toBe(200);
      expect(calls[0].body.max_tokens).toBe(expected);
    });
  }
});

describe("usage rows", () => {
  it("keeps one user_usage row per user and metric across calls", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message("Rapat Mingguan"));

    expect((await callAi(sqlite, TITLE)).status).toBe(200);
    expect((await callAi(sqlite, TITLE)).status).toBe(200);

    const rows = sqlite
      .query("SELECT count(*) AS n, sum(usage_count) AS total FROM user_usage WHERE user_id = ? AND metric_name = 'ai_title'")
      .get(USER_ID) as { n: number; total: number };
    expect(rows).toEqual({ n: 1, total: 2 });
  });
});
