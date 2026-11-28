// The per-user usage counter under concurrent requests. transcribe-audio counts one
// voice_transcription use; only its Workers AI binding is stubbed.
import { describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import type { DbPort, DbStatement } from "../db/port";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";
import { callMultipart, usage } from "./aiHarness";

const AI = { run: async () => ({ text: "Halo", transcription_info: { duration: 1 } }) };

function audioForm(): FormData {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }), "recording.webm");
  return form;
}

const transcribe = (sqlite: Database, env: Record<string, unknown>, userId: string): Promise<Response> =>
  callMultipart("transcribe-audio", sqlite, audioForm(), { AI, ...env }, userId);

const METRIC = "voice_transcription";
/** The free plan allowance of transcribe-audio. */
const FREE_LIMIT = 10;
const USER_ID = "user-usage-id";
/** The creator account, named by the CREATOR_USER_ID secret, has no limit. */
const CREATOR_USER_ID = "00000000-0000-4000-8000-0000000000c1";

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * D1 answers over the network, so parallel requests interleave between statements. The
 * in-memory adapter answers within one microtask; this wrapper makes every statement wait
 * for the next task first, so the requests of one Promise.all really overlap.
 */
function interleaving(db: DbPort): DbPort {
  const wrap = (statement: DbStatement): DbStatement => ({
    bind: (...values: unknown[]) => wrap(statement.bind(...values)),
    all: async <T = Record<string, unknown>>() => {
      await nextTask();
      return await statement.all<T>();
    },
    first: async <T = Record<string, unknown>>() => {
      await nextTask();
      return await statement.first<T>();
    },
    run: async () => {
      await nextTask();
      return await statement.run();
    },
  });
  return { prepare: (sql: string) => wrap(db.prepare(sql)) };
}

async function transcribeInParallel(sqlite: Database, calls: number, userId = USER_ID): Promise<number[]> {
  const db = interleaving(d1FromSqlite(sqlite));
  const responses = await Promise.all(
    Array.from({ length: calls }, () => transcribe(sqlite, { DB: db, CREATOR_USER_ID }, userId)),
  );
  return responses.map((res) => res.status);
}

const count = (statuses: number[], status: number): number => statuses.filter((value) => value === status).length;

function resetAt(sqlite: Database): string {
  const row = sqlite
    .query("SELECT reset_at FROM user_usage WHERE user_id = ? AND metric_name = ?")
    .get(USER_ID, METRIC) as { reset_at: string };
  return row.reset_at;
}

describe("usage counter under parallel requests", () => {
  it("lets exactly the allowance through when more requests arrive at once", async () => {
    const sqlite = prodWithPendingSqlite();

    const statuses = await transcribeInParallel(sqlite, FREE_LIMIT + 5);

    expect(count(statuses, 200)).toBe(FREE_LIMIT);
    expect(count(statuses, 403)).toBe(5);
    expect(usage(sqlite, METRIC, USER_ID)).toBe(FREE_LIMIT);
  });

  it("starts an expired period once and still lets exactly the allowance through", async () => {
    const sqlite = prodWithPendingSqlite();
    const expired = "2020-01-01T00:00:00.000Z";
    sqlite
      .query(
        "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES ('usage-1', ?, ?, ?, 'monthly', ?, ?, ?)",
      )
      .run(USER_ID, METRIC, FREE_LIMIT, expired, expired, expired);

    const statuses = await transcribeInParallel(sqlite, FREE_LIMIT + 5);

    expect(count(statuses, 200)).toBe(FREE_LIMIT);
    expect(count(statuses, 403)).toBe(5);
    expect(usage(sqlite, METRIC, USER_ID)).toBe(FREE_LIMIT);
    expect(new Date(resetAt(sqlite)).getTime()).toBeGreaterThan(Date.now());
  });

  it("counts every parallel request of an account without a limit", async () => {
    const sqlite = prodWithPendingSqlite();

    const statuses = await transcribeInParallel(sqlite, 12, CREATOR_USER_ID);

    expect(count(statuses, 200)).toBe(12);
    expect(usage(sqlite, METRIC, CREATOR_USER_ID)).toBe(12);
  });

  it("refuses the request after the allowance is used", async () => {
    const sqlite = prodWithPendingSqlite();
    await transcribeInParallel(sqlite, FREE_LIMIT);

    const res = await transcribe(sqlite, {}, USER_ID);

    expect(res.status).toBe(403);
    expect(usage(sqlite, METRIC, USER_ID)).toBe(FREE_LIMIT);
  });
});
