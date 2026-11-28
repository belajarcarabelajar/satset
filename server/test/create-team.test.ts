import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// Creating a team requires an active Team subscription (owner decision
// 2026-11-11). The create_team RPC writes the team and the owner row; the
// table gateway no longer accepts team inserts or owner rows from clients.
const FREE = "user-free";
const PRO = "user-pro";
const TEAM = "user-team";
const LAPSED = "user-lapsed";
const NOW = "2026-01-01T00:00:00.000Z";

let db: DbPort;

async function exec(sql: string, ...params: unknown[]) {
  await db.prepare(sql).bind(...params).run();
}

async function all(sql: string, ...params: unknown[]) {
  return (await db.prepare(sql).bind(...params).all<Record<string, unknown>>()).results;
}

async function subscribe(user: string, tier: string, status = "active") {
  await exec(
    "INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, updated_at, mode) VALUES (?, ?, ?, ?, ?, ?, 'live')",
    `sub-${user}`,
    user,
    tier,
    status,
    NOW,
    NOW,
  );
}

const rpc = (args: Record<string, unknown>): DbRequest => ({ action: "rpc", fn: "create_team", args });

function req(table: string, action: string, extra: Partial<DbRequest> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra };
}

const as = (id: string) => ({ id });

beforeEach(async () => {
  db = freshDb();
  await subscribe(PRO, "pro");
  await subscribe(TEAM, "team");
  await subscribe(LAPSED, "team", "canceled");
});

describe("create_team", () => {
  for (const [label, user] of [
    ["a Free user (no subscription)", FREE],
    ["a Pro user", PRO],
    ["a user whose Team subscription was canceled", LAPSED],
  ] as const) {
    test(`${label} is refused with team_plan_required and nothing is written`, async () => {
      const res = await handleDb(rpc({ p_name: "Tim" }), as(user), db);
      expect(res.status).toBe(403);
      expect((res.body as { code: string }).code).toBe("team_plan_required");
      expect(await all("SELECT id FROM teams")).toEqual([]);
      expect(await all("SELECT id FROM team_members")).toEqual([]);
    });
  }

  test("a Team user gets the team and an owner membership row", async () => {
    const res = await handleDb(rpc({ p_name: "  Tim Satset  " }), as(TEAM), db);
    expect(res.status).toBe(200);
    const team = res.body as { id: string; name: string; owner_id: string };
    expect(team).toMatchObject({ name: "Tim Satset", owner_id: TEAM });
    expect(await all("SELECT id, name, owner_id FROM teams")).toEqual([{ id: team.id, name: "Tim Satset", owner_id: TEAM }]);
    expect(await all("SELECT team_id, user_id, role FROM team_members")).toEqual([{ team_id: team.id, user_id: TEAM, role: "owner" }]);
  });

  test("a Team user without a name is 400", async () => {
    const res = await handleDb(rpc({ p_name: "   " }), as(TEAM), db);
    expect(res.status).toBe(400);
    expect(await all("SELECT id FROM teams")).toEqual([]);
  });

  test("anonymous callers are 401", async () => {
    const res = await handleDb(rpc({ p_name: "Tim" }), null, db);
    expect(res.status).toBe(401);
  });
});

describe("direct team writes", () => {
  test("a direct insert into teams is refused, even for a Team user", async () => {
    const res = await handleDb(req("teams", "insert", { data: { id: "team-x", name: "Tim" } }), as(TEAM), db);
    expect(res.status).toBe(403);
    expect(await all("SELECT id FROM teams")).toEqual([]);
  });

  test("the team owner cannot insert another owner row into team_members", async () => {
    const created = (await handleDb(rpc({ p_name: "Tim" }), as(TEAM), db)).body as { id: string };
    const res = await handleDb(req("team_members", "insert", { data: { team_id: created.id, user_id: PRO, role: "owner" } }), as(TEAM), db);
    expect(res.status).toBe(403);
    expect(await all("SELECT user_id FROM team_members WHERE role = 'owner'")).toEqual([{ user_id: TEAM }]);
  });

  test("control: the team owner still adds a member directly", async () => {
    const created = (await handleDb(rpc({ p_name: "Tim" }), as(TEAM), db)).body as { id: string };
    const res = await handleDb(req("team_members", "insert", { data: { team_id: created.id, user_id: PRO, role: "member" } }), as(TEAM), db);
    expect(res.status).toBe(201);
    expect(await all("SELECT role FROM team_members WHERE user_id = ?", PRO)).toEqual([{ role: "member" }]);
  });
});
