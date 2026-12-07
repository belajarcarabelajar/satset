import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// 0/1 columns reach the client as true/false, so a JSX `{flag && ...}` never
// renders a stray "0" and `flag === true` means what it says.
const A = "user-a";
const NOW = "2026-01-01T00:00:00.000Z";

let db: DbPort;

async function exec(sql: string, ...params: unknown[]) {
  await db.prepare(sql).bind(...params).run();
}

function req(table: string, fields: string): DbRequest {
  return { table, action: "select", filters: [], data: null, orderBy: null, range: null, limit: null, fields };
}

const as = (id: string) => ({ id });

async function read(table: string, col: string) {
  const res = await handleDb(req(table, `id, ${col}`), as(A), db);
  expect(res.status).toBe(200);
  return Object.fromEntries((res.body as Record<string, unknown>[]).map((r) => [r.id, r[col]]));
}

beforeEach(async () => {
  db = freshDb();
  await exec(
    "INSERT INTO profiles (id, display_name, email, role, forum_role, blog_role, is_banned, created_at, updated_at) VALUES (?, 'name-a', 'a@example.com', 'user', 'member', 'reader', 1, ?, ?)",
    A,
    NOW,
    NOW,
  );
});

describe("0/1 flags come back as booleans", () => {
  test("profiles.is_banned", async () => {
    expect((await read("profiles", "is_banned"))[A]).toBe(true);
    await exec("UPDATE profiles SET is_banned = 0 WHERE id = ?", A);
    expect((await read("profiles", "is_banned"))[A]).toBe(false);
  });

  test("notifications.is_read", async () => {
    for (const [id, flag] of [["n-read", 1], ["n-unread", 0]] as const) {
      await exec("INSERT INTO notifications (id, user_id, type, title, is_read, created_at) VALUES (?, ?, 'system', 't', ?, ?)", id, A, flag, NOW);
    }
    expect(await read("notifications", "is_read")).toEqual({ "n-read": true, "n-unread": false });
  });

  test("weekly_challenges.is_active", async () => {
    for (const [id, flag] of [["wc-on", 1], ["wc-off", 0]] as const) {
      await exec("INSERT INTO weekly_challenges (id, title, target_type, target_value, starts_at, ends_at, is_active) VALUES (?, 't', 'notes', 1, ?, ?, ?)", id, NOW, NOW, flag);
    }
    expect(await read("weekly_challenges", "is_active")).toEqual({ "wc-on": true, "wc-off": false });
  });

  test("challenge_templates.is_enabled", async () => {
    for (const [id, flag] of [["ct-on", 1], ["ct-off", 0]] as const) {
      await exec(
        "INSERT INTO challenge_templates (id, title, description, target_type, min_target, max_target, min_xp, max_xp, frequency, difficulty, is_enabled) VALUES (?, 't', 'd', 'notes', 1, 2, 1, 2, 'weekly', 'easy', ?)",
        id,
        flag,
      );
    }
    expect(await read("challenge_templates", "is_enabled")).toEqual({ "ct-on": true, "ct-off": false });
  });
  test("subscriptions.cancel_at_period_end", async () => {
    for (const [id, flag] of [["sub-cancel", 1], ["sub-keep", 0]] as const) {
      await exec("INSERT INTO subscriptions (id, user_id, plan_tier, status, mode, cancel_at_period_end) VALUES (?, ?, 'pro', 'active', 'live', ?)", id, A, flag);
    }
    expect(await read("subscriptions", "cancel_at_period_end")).toEqual({ "sub-cancel": true, "sub-keep": false });
  });

  test("onboarding_surveys.skipped", async () => {
    for (const [id, flag] of [["survey-skipped", 1], ["survey-done", 0]] as const) {
      await exec("INSERT INTO onboarding_surveys (id, user_id, skipped) VALUES (?, ?, ?)", id, A, flag);
    }
    expect(await read("onboarding_surveys", "skipped")).toEqual({ "survey-skipped": true, "survey-done": false });
  });

  test("telegram_integrations.photo_ocr_consent", async () => {
    for (const [id, flag] of [["tg-on", 1], ["tg-off", 0]] as const) {
      await exec("INSERT INTO telegram_integrations (id, user_id, paired, created_at, photo_ocr_consent) VALUES (?, ?, 1, ?, ?)", id, A, NOW, flag);
    }
    expect(await read("telegram_integrations", "photo_ocr_consent")).toEqual({ "tg-on": true, "tg-off": false });
  });
});
