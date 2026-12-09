import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// The team page lists members with their display name and avatar through
// get_team_members_with_profiles; nothing else from profiles may leave.
const OWNER = "user-owner";
const MEMBER = "user-member";
const NOPROFILE = "user-noprofile";
const OUTSIDER = "user-outsider";
const OTHER = "user-other";
const TEAM = "team-a";
const OTHER_TEAM = "team-b";
const NOW = "2026-01-01T00:00:00.000Z";

let db: DbPort;

async function exec(sql: string, ...params: unknown[]) {
  await db.prepare(sql).bind(...params).run();
}

async function team(id: string, owner: string) {
  await exec("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", id, "Tim", owner, NOW, NOW);
}

async function member(teamId: string, user: string, role: string, createdAt: string) {
  await exec(
    "INSERT INTO team_members (id, team_id, user_id, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    `tm-${teamId}-${user}`,
    teamId,
    user,
    role,
    createdAt,
    createdAt,
  );
}

async function profile(id: string, displayName: string, avatarUrl: string | null) {
  await exec(
    "INSERT INTO profiles (id, display_name, avatar_url, email, phone_number, encryption_salt, forum_role, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'member', 'user', ?, ?)",
    id,
    displayName,
    avatarUrl,
    `${id}@example.com`,
    "+620000000000",
    "salt-secret",
    NOW,
    NOW,
  );
}

const rpc = (args: Record<string, unknown>): DbRequest => ({ action: "rpc", fn: "get_team_members_with_profiles", args });
const as = (id: string) => ({ id });

beforeEach(async () => {
  db = freshDb();
  await team(TEAM, OWNER);
  await team(OTHER_TEAM, OTHER);
  await profile(OWNER, "Owner Name", "https://example.com/owner.png");
  await profile(MEMBER, "Member Name", null);
  await profile(OTHER, "Other Name", null);
  // Inserted out of order so the result order has to come from created_at.
  await member(TEAM, NOPROFILE, "member", "2026-01-03T00:00:00.000Z");
  await member(TEAM, OWNER, "owner", "2026-01-01T00:00:00.000Z");
  await member(TEAM, MEMBER, "admin", "2026-01-02T00:00:00.000Z");
  await member(OTHER_TEAM, OTHER, "owner", "2026-01-01T00:00:00.000Z");
});

describe("get_team_members_with_profiles", () => {
  test("a member gets every member of the team, oldest first, with display name and avatar only", async () => {
    const res = await handleDb(rpc({ p_team_id: TEAM }), as(MEMBER), db);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: `tm-${TEAM}-${OWNER}`,
        team_id: TEAM,
        user_id: OWNER,
        role: "owner",
        created_at: "2026-01-01T00:00:00.000Z",
        profiles: { display_name: "Owner Name", avatar_url: "https://example.com/owner.png" },
      },
      {
        id: `tm-${TEAM}-${MEMBER}`,
        team_id: TEAM,
        user_id: MEMBER,
        role: "admin",
        created_at: "2026-01-02T00:00:00.000Z",
        profiles: { display_name: "Member Name", avatar_url: null },
      },
      {
        id: `tm-${TEAM}-${NOPROFILE}`,
        team_id: TEAM,
        user_id: NOPROFILE,
        role: "member",
        created_at: "2026-01-03T00:00:00.000Z",
        profiles: null,
      },
    ]);
  });

  test("the response carries no email, phone number, salt or profile role", async () => {
    const res = await handleDb(rpc({ p_team_id: TEAM }), as(OWNER), db);
    const text = JSON.stringify(res.body);
    for (const secret of ["@example.com", "+620000000000", "salt-secret", "encryption_salt", "phone_number", "email"]) {
      expect(text).not.toContain(secret);
    }
  });

  test("a non-member gets an empty list, like a filtered read of team_members", async () => {
    const res = await handleDb(rpc({ p_team_id: TEAM }), as(OUTSIDER), db);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("a member of another team gets an empty list for this team", async () => {
    const res = await handleDb(rpc({ p_team_id: TEAM }), as(OTHER), db);
    expect(res.body).toEqual([]);
  });

  test("the team owner without an owner row in team_members still gets the list", async () => {
    await exec("DELETE FROM team_members WHERE user_id = ?", OWNER);
    const res = await handleDb(rpc({ p_team_id: TEAM }), as(OWNER), db);
    expect(res.status).toBe(200);
    expect((res.body as { user_id: string }[]).map((m) => m.user_id)).toEqual([MEMBER, NOPROFILE]);
  });

  for (const [label, args] of [
    ["a missing", {}],
    ["an empty", { p_team_id: "" }],
    ["a non-string", { p_team_id: 42 }],
  ] as const) {
    test(`${label} p_team_id is 400`, async () => {
      const res = await handleDb(rpc(args), as(MEMBER), db);
      expect(res.status).toBe(400);
      expect((res.body as { code: string }).code).toBe("bad_args");
    });
  }

  test("anonymous callers are 401", async () => {
    const res = await handleDb(rpc({ p_team_id: TEAM }), null, db);
    expect(res.status).toBe(401);
  });
});
