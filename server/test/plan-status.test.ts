// The creator account comes from the CREATOR_USER_ID secret, never from the source. These tests
// drive the real Pages handlers on the SQLite D1 port; ids are synthetic.
import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest as dbHandler } from "../../functions/api/db";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";
import { onRequest as notesHandler } from "../../functions/api/notes";
import type { DbPort, DbStatement } from "../db/port";
import { callAi, callFunction, message, SECRET, stubAnthropic } from "./aiHarness";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";
import { signTestToken } from "./token";

const CREATOR = "00000000-0000-4000-8000-0000000000c1";
const MEMBER = "00000000-0000-4000-8000-0000000000c2";
const OTHER = "00000000-0000-4000-8000-0000000000c3";
const NOW = "2026-01-01T00:00:00.000Z";

type Handler = (context: unknown) => Promise<Response>;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function seedCreatorTeam(sqlite: Database): void {
  sqlite.run("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES ('team-c', 'Tim', ?, ?, ?)", [CREATOR, NOW, NOW]);
  sqlite.run(
    "INSERT INTO team_members (id, team_id, user_id, role, created_at, updated_at) VALUES ('tm-c', 'team-c', ?, 'member', ?, ?)",
    [MEMBER, NOW, NOW],
  );
}

function subscribe(sqlite: Database, userId: string, tier: string): void {
  sqlite.run(
    "INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES (?, ?, ?, 'active', ?, 'live')",
    [`sub-${userId}`, userId, tier, NOW],
  );
}

function seedNotes(sqlite: Database, userId: string, count: number): void {
  for (let i = 0; i < count; i++) {
    sqlite.run("INSERT INTO notes (id, user_id, title, timestamp, created_at, updated_at) VALUES (?, ?, 't', 1, ?, ?)", [
      `${userId}-note-${i}`,
      userId,
      NOW,
      NOW,
    ]);
  }
}

const planStatus = (sqlite: Database, userId: string, env: Record<string, unknown> = { CREATOR_USER_ID: CREATOR }) =>
  callFunction("plan-status", sqlite, {}, env, userId);

/** A D1 port whose team and subscription reads fail, the way a D1 outage looks to the handler. */
function failingPlanReads(sqlite: Database): DbPort {
  const real = d1FromSqlite(sqlite);
  const failing: DbStatement = {
    bind: () => failing,
    all: async () => {
      throw new Error("D1_ERROR");
    },
    first: async () => {
      throw new Error("D1_ERROR");
    },
    run: async () => {
      throw new Error("D1_ERROR");
    },
  };
  return { prepare: (sql: string) => (/teams|team_members|subscriptions/.test(sql) ? failing : real.prepare(sql)) };
}

describe("POST /api/functions/plan-status", () => {
  it("answers the creator with Team, creator true, and the creator's own team in creatorTeamIds", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCreatorTeam(sqlite);

    const res = await planStatus(sqlite, CREATOR);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tier: "team", creator: true, creatorTeamIds: ["team-c"] });
  });

  it("answers a member of the creator's team with that team in creatorTeamIds and their own tier", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCreatorTeam(sqlite);

    const res = await planStatus(sqlite, MEMBER);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tier: "free", creator: false, creatorTeamIds: ["team-c"] });
  });

  it("answers any other user with their subscription tier and no creator flags", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCreatorTeam(sqlite);
    subscribe(sqlite, OTHER, "pro");

    const res = await planStatus(sqlite, OTHER);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tier: "pro", creator: false, creatorTeamIds: [] });
  });

  it("lists only the creator-owned teams the caller belongs to, not their other teams", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCreatorTeam(sqlite);
    sqlite.run("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES ('team-c2', 'Tim 2', ?, ?, ?)", [CREATOR, NOW, NOW]);
    sqlite.run("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES ('team-o', 'Lain', ?, ?, ?)", [OTHER, NOW, NOW]);
    sqlite.run(
      "INSERT INTO team_members (id, team_id, user_id, role, created_at, updated_at) VALUES ('tm-o', 'team-o', ?, 'member', ?, ?)",
      [MEMBER, NOW, NOW],
    );

    const member = await planStatus(sqlite, MEMBER);
    const creator = await planStatus(sqlite, CREATOR);

    expect(await member.json()).toEqual({ tier: "free", creator: false, creatorTeamIds: ["team-c"] });
    expect(((await creator.json()) as { creatorTeamIds: string[] }).creatorTeamIds.sort()).toEqual(["team-c", "team-c2"]);
  });

  it("is 401 without a token or with an invalid one", async () => {
    const sqlite = prodWithPendingSqlite();
    const env = { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, CREATOR_USER_ID: CREATOR };
    const bare = new Request("https://satset.test/api/functions/plan-status", { method: "POST" });
    const forged = new Request("https://satset.test/api/functions/plan-status", {
      method: "POST",
      headers: { Authorization: `Bearer ${await signTestToken({ sub: CREATOR }, "wrong-secret")}` },
    });

    expect((await (functionsHandler as unknown as Handler)({ request: bare, env })).status).toBe(401);
    expect((await (functionsHandler as unknown as Handler)({ request: forged, env })).status).toBe(401);
  });

  for (const [label, env] of [
    ["unset", {}],
    ["blank", { CREATOR_USER_ID: "   " }],
  ] as const) {
    it(`makes nobody the creator when the secret is ${label}`, async () => {
      const sqlite = prodWithPendingSqlite();
      seedCreatorTeam(sqlite);

      const creator = await planStatus(sqlite, CREATOR, env);
      const member = await planStatus(sqlite, MEMBER, env);

      expect(await creator.json()).toEqual({ tier: "free", creator: false, creatorTeamIds: [] });
      expect(await member.json()).toEqual({ tier: "free", creator: false, creatorTeamIds: [] });
    });
  }

  it("keeps the creator on Team, without a team, when the plan reads fail (creator status does not depend on D1)", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCreatorTeam(sqlite);

    const res = await callFunction("plan-status", sqlite, {}, { CREATOR_USER_ID: CREATOR, DB: failingPlanReads(sqlite) }, CREATOR);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tier: "team", creator: true, creatorTeamIds: [] });
  });

  it("answers free with no team when the plan reads fail", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCreatorTeam(sqlite);

    const res = await callFunction("plan-status", sqlite, {}, { CREATOR_USER_ID: CREATOR, DB: failingPlanReads(sqlite) }, MEMBER);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tier: "free", creator: false, creatorTeamIds: [] });
  });
});

async function asUser(userId: string): Promise<Record<string, string>> {
  const token = await signTestToken({ sub: userId, email: "c@example.com" }, SECRET);
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

async function createTeam(sqlite: Database, env: Record<string, unknown>): Promise<Response> {
  const request = new Request("http://localhost/api/db", {
    method: "POST",
    headers: await asUser(CREATOR),
    body: JSON.stringify({ action: "rpc", fn: "create_team", args: { p_name: "Tim" } }),
  });
  return await (dbHandler as unknown as Handler)({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...env } });
}

async function postNote(sqlite: Database, env: Record<string, unknown>): Promise<Response> {
  const request = new Request("http://localhost/api/notes", {
    method: "POST",
    headers: await asUser(CREATOR),
    body: JSON.stringify({ id: "n-51", title: "Judul", content: "Isi", timestamp: 1 }),
  });
  return await (notesHandler as unknown as Handler)({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...env } });
}

async function insertNoteThroughDb(sqlite: Database, env: Record<string, unknown>): Promise<Response> {
  const request = new Request("http://localhost/api/db", {
    method: "POST",
    headers: await asUser(CREATOR),
    body: JSON.stringify({
      table: "notes",
      action: "insert",
      filters: [],
      data: { id: "n-51", title: "x", content: "y", timestamp: 1 },
      orderBy: null,
      range: null,
      limit: null,
      fields: "*",
    }),
  });
  return await (dbHandler as unknown as Handler)({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...env } });
}

describe("the creator secret on the other routes", () => {
  it("lifts the Free note limit on /api/db inserts for the creator only while the secret names them", async () => {
    const named = prodWithPendingSqlite();
    seedNotes(named, CREATOR, 50);
    expect((await insertNoteThroughDb(named, { CREATOR_USER_ID: CREATOR })).status).toBe(201);

    const blank = prodWithPendingSqlite();
    seedNotes(blank, CREATOR, 50);
    const refused = await insertNoteThroughDb(blank, { CREATOR_USER_ID: "  " });
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { code: string }).code).toBe("note_limit");
  });

  it("lets the creator create a team without a subscription only while the secret names them", async () => {
    expect((await createTeam(prodWithPendingSqlite(), { CREATOR_USER_ID: CREATOR })).status).toBe(200);
    expect((await createTeam(prodWithPendingSqlite(), {})).status).toBe(403);
  });

  it("lifts the Free note limit on POST /api/notes for the creator only while the secret names them", async () => {
    const named = prodWithPendingSqlite();
    seedNotes(named, CREATOR, 50);
    expect((await postNote(named, { CREATOR_USER_ID: CREATOR })).status).toBe(201);

    const unnamed = prodWithPendingSqlite();
    seedNotes(unnamed, CREATOR, 50);
    expect((await postNote(unnamed, {})).status).toBe(403);
  });

  it("gives the creator unlimited generate-ai-content only while the secret names them", async () => {
    const usedUp = () => {
      const sqlite = prodWithPendingSqlite();
      sqlite.run(
        "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES ('u-1', ?, 'ai_writing_assistant', 10, 'monthly', '2999-01-01T00:00:00.000Z', ?, ?)",
        [CREATOR, NOW, NOW],
      );
      return sqlite;
    };
    stubAnthropic(message("Hasil"));

    expect((await callAi(usedUp(), { content: "Catatan", type: "improve" }, { CREATOR_USER_ID: CREATOR }, CREATOR)).status).toBe(200);
    expect((await callAi(usedUp(), { content: "Catatan", type: "improve" }, {}, CREATOR)).status).toBe(403);
  });
});
