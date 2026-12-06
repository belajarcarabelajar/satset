import { assertNoteLimit, getPlanTier } from "../billing/plan";
import type { DbPort } from "../db/port";
import { DetailedPolicyError, LEGACY_NOTES_SQL, isV3 } from "./e2ee";
import { roleQuery, type RoleAtom } from "./scope";
import { PolicyError, type Actor, type RpcHandler } from "./types";

const empty: RpcHandler = async () => [];

/** An RPC that anonymous callers may reach; `actor` is null for them. */
export type PublicRpcHandler = (args: Record<string, unknown>, actor: Actor | null, db: DbPort) => Promise<unknown>;

const DAILY_IMPORT_LIMIT = 50;

function stringArg(args: Record<string, unknown>, name: string): string {
  const value = args[name];
  if (typeof value !== "string" || value === "") throw new PolicyError(400, "bad_args", `Missing ${name}`);
  return value;
}

interface ShareRow {
  user_id: string;
  encrypted_content: string;
  nonce: string;
  created_at: string;
  expires_at: string | null;
  view_count: number;
  visibility: string;
  team_id: string | null;
}

/** A live share for the token, or 404 when it is unknown or expired. */
async function liveShare(db: DbPort, token: string): Promise<ShareRow> {
  const row = await db
    .prepare(
      "SELECT user_id, encrypted_content, nonce, created_at, expires_at, view_count, visibility, team_id FROM shared_notes WHERE token = ? AND (expires_at IS NULL OR expires_at > ?)",
    )
    .bind(token, new Date().toISOString())
    .first<ShareRow>();
  if (!row) throw new PolicyError(404, "not_found", "SHARE_NOT_FOUND");
  return row;
}

async function assertCanView(db: DbPort, row: ShareRow, actor: Actor | null): Promise<void> {
  if (row.visibility === "public" || row.user_id === actor?.id) return;
  // 403 rather than 401 for anonymous viewers: the client treats 401 as an expired session and signs out.
  if (row.visibility === "team" && actor && row.team_id) {
    const member = await db.prepare("SELECT 1 AS ok FROM team_members WHERE team_id = ? AND user_id = ?").bind(row.team_id, actor.id).first();
    if (member) return;
  }
  if (!actor) throw new PolicyError(403, "auth_required", "AUTH_REQUIRED");
  if (row.visibility === "team") throw new PolicyError(403, "team_access_denied", "TEAM_ACCESS_DENIED");
  throw new PolicyError(403, "private_access_denied", "PRIVATE_ACCESS_DENIED");
}

/** Ciphertext and non-secret metadata only; the share key lives in the link fragment. */
const getSharedNoteByToken: PublicRpcHandler = async (args, actor, db) => {
  const row = await liveShare(db, stringArg(args, "token_val"));
  await assertCanView(db, row, actor);
  await db.prepare("UPDATE shared_notes SET view_count = view_count + 1 WHERE token = ?").bind(args.token_val).run();
  return [
    {
      encrypted_content: row.encrypted_content,
      nonce: row.nonce,
      created_at: row.created_at,
      expires_at: row.expires_at,
      view_count: row.view_count + 1,
      visibility: row.visibility,
    },
  ];
};

const getMySharedLink: RpcHandler = async (args, actor, db) => {
  const { results } = await db
    .prepare("SELECT token, expires_at, created_at, visibility, team_id FROM shared_notes WHERE note_id = ? AND user_id = ?")
    .bind(stringArg(args, "p_note_id"), actor.id)
    .all();
  return results;
};

/** The client decrypts the share and re-encrypts it with its own DEK, so only v3 reaches the server. */
const importSharedNote: RpcHandler = async (args, actor, db) => {
  const title = stringArg(args, "p_title");
  const content = stringArg(args, "p_content");
  if (!isV3(title) || !isV3(content)) throw new PolicyError(400, "not_v3", "Imported notes must be v3 ciphertext");
  // Same rule as viewing: a private share is its owner's, a team share its members'.
  await assertCanView(db, await liveShare(db, stringArg(args, "p_token")), actor);
  const now = new Date();
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const used = await db
    .prepare("SELECT COUNT(*) AS cnt FROM note_import_log WHERE user_id = ? AND imported_at > ?")
    .bind(actor.id, since)
    .first<{ cnt: number }>();
  if ((used?.cnt ?? 0) >= DAILY_IMPORT_LIMIT) throw new PolicyError(429, "import_limit", "IMPORT_LIMIT_EXCEEDED");
  await assertNoteLimit(db, actor.id, 1, actor.creator ? actor.id : undefined);
  const id = crypto.randomUUID();
  const iso = now.toISOString();
  await db
    .prepare("INSERT INTO notes (id, user_id, title, content, timestamp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, actor.id, title, content, now.getTime(), iso, iso)
    .run();
  await db.prepare("INSERT INTO note_import_log (id, user_id, imported_at) VALUES (?, ?, ?)").bind(crypto.randomUUID(), actor.id, iso).run();
  return { id };
};

/** Explicit allowlist of RPCs the gateway runs without a signed-in caller. */
export const PUBLIC_RPC: Record<string, PublicRpcHandler> = {
  get_shared_note_by_token: getSharedNoteByToken,
};

/**
 * Sets `user_keys.migrated_at` once none of the caller's notes is legacy. The
 * NOT EXISTS sits in the same UPDATE so the check and the flag cannot drift
 * apart between two statements. `profiles.encryption_salt` is kept (owner
 * decision): another device may still hold unsynced legacy items, and the salt
 * is not secret, since the server already holds the user id and email.
 */
const completeMigration: RpcHandler = async (_args, actor, db) => {
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE user_keys SET migrated_at = COALESCE(migrated_at, ?), updated_at = ? WHERE user_id = ? AND NOT EXISTS (SELECT 1 ${LEGACY_NOTES_SQL})`,
    )
    .bind(now, now, actor.id, actor.id)
    .run();
  if (res.meta.changes === 0) {
    // Without a key row the legacy salt is still the only way to read old notes, so it must stay.
    const keys = await db.prepare("SELECT 1 AS present FROM user_keys WHERE user_id = ?").bind(actor.id).first();
    if (!keys) throw new PolicyError(409, "user_keys_missing", "No user_keys row for this user");
    const legacy = await db.prepare(`SELECT COUNT(*) AS cnt ${LEGACY_NOTES_SQL}`).bind(actor.id).first<{ cnt: number }>();
    throw new DetailedPolicyError(409, "legacy_notes_remaining", "Some notes are not v3 yet", { count: legacy?.cnt ?? 0 });
  }
  return { success: true };
};

const BLOG_EDITOR: RoleAtom = { kind: "role", col: "blog_role", anyOf: ["author", "admin"] };
const MAX_POST_TAGS = 100;

/**
 * Replaces the tags of one post, for blog authors and admins (the same rule
 * as writes to `blog_posts`). Both statements read the list through
 * `json_each`, so its length never touches the bound-parameter limit. DbPort
 * has no batch: the insert runs first, so a failure between the two leaves
 * extra tags on the post, never none.
 */
const setPostTags: RpcHandler = async (args, actor, db) => {
  const postId = stringArg(args, "p_post_id");
  const tagIds = args.p_tag_ids;
  if (!Array.isArray(tagIds) || !tagIds.every((id) => typeof id === "string" && id !== "")) {
    throw new PolicyError(400, "bad_args", "p_tag_ids must be a list of tag ids");
  }
  if (tagIds.length > MAX_POST_TAGS) throw new PolicyError(400, "bad_args", `At most ${MAX_POST_TAGS} tags per post`);
  const role = roleQuery(BLOG_EDITOR, actor.id);
  if (!(await db.prepare(role.sql).bind(...role.params).first())) throw new PolicyError(403, "forbidden", "Not allowed");
  if (!(await db.prepare("SELECT 1 AS ok FROM blog_posts WHERE id = ?").bind(postId).first())) {
    throw new PolicyError(404, "not_found", "Post not found");
  }
  const list = JSON.stringify(tagIds);
  await db
    .prepare(
      "INSERT OR IGNORE INTO blog_post_tags (post_id, tag_id) SELECT ?, id FROM blog_tags WHERE id IN (SELECT value FROM json_each(?))",
    )
    .bind(postId, list)
    .run();
  await db
    .prepare("DELETE FROM blog_post_tags WHERE post_id = ? AND tag_id NOT IN (SELECT value FROM json_each(?))")
    .bind(postId, list)
    .run();
  return { success: true };
};

const MAX_TEAM_NAME = 100;

/**
 * Creates a team owned by the caller, for an active Team subscription or the creator only.
 * The plan is checked before the arguments, so a caller without Team learns
 * nothing else. DbPort has no batch, so the two inserts are not atomic: the
 * team row goes first and a failed owner row deletes it again; a team left
 * without that row still counts its `owner_id` as owner (scope.ts).
 */
const createTeam: RpcHandler = async (args, actor, db) => {
  if (!actor.creator && (await getPlanTier(db, actor.id)) !== "team") {
    throw new PolicyError(403, "team_plan_required", "Creating a team requires the Team plan");
  }
  const name = typeof args.p_name === "string" ? args.p_name.trim() : "";
  if (name === "" || name.length > MAX_TEAM_NAME) throw new PolicyError(400, "bad_args", `p_name must be 1 to ${MAX_TEAM_NAME} characters`);
  const now = new Date().toISOString();
  const team = { id: crypto.randomUUID(), name, owner_id: actor.id, created_at: now, updated_at: now };
  await db
    .prepare("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
    .bind(team.id, team.name, team.owner_id, now, now)
    .run();
  try {
    await db
      .prepare("INSERT INTO team_members (id, team_id, user_id, role, created_at, updated_at) VALUES (?, ?, ?, 'owner', ?, ?)")
      .bind(crypto.randomUUID(), team.id, actor.id, now, now)
      .run();
  } catch (error) {
    await db.prepare("DELETE FROM teams WHERE id = ?").bind(team.id).run();
    throw error;
  }
  return team;
};

interface TeamMemberRow {
  id: string;
  team_id: string;
  user_id: string;
  role: string;
  created_at: string;
  profile_id: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

/**
 * The team's members with display name and avatar, for members and the owner
 * (the same rule as scope.ts teamMemberCondition). A non-member gets [], as a
 * filtered read of team_members would give them.
 */
const getTeamMembersWithProfiles: RpcHandler = async (args, actor, db) => {
  const teamId = stringArg(args, "p_team_id");
  const allowed = await db
    .prepare(
      "SELECT 1 AS ok WHERE EXISTS (SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?) OR EXISTS (SELECT 1 FROM teams WHERE id = ? AND owner_id = ?)",
    )
    .bind(teamId, actor.id, teamId, actor.id)
    .first();
  if (!allowed) return [];
  const { results } = await db
    .prepare(
      "SELECT m.id, m.team_id, m.user_id, m.role, m.created_at, p.id AS profile_id, p.display_name, p.avatar_url FROM team_members m LEFT JOIN profiles p ON p.id = m.user_id WHERE m.team_id = ? ORDER BY m.created_at ASC, m.id ASC",
    )
    .bind(teamId)
    .all<TeamMemberRow>();
  return results.map(({ profile_id, display_name, avatar_url, ...member }) => ({
    ...member,
    profiles: profile_id === null ? null : { display_name, avatar_url },
  }));
};

/**
 * Closed registry: a function name missing here is refused with 403. The
 * stubs return `[]` because the UI calls them but no server implementation
 * exists yet (team, achievement and forum RPCs, and `get_related_posts`,
 * stay mocked). `search_notes`
 * is gone: titles and contents are ciphertext, so the client searches the
 * notes it has decrypted.
 */
export const RPC: Record<string, RpcHandler> = {
  e2ee_complete_migration: completeMigration,
  check_my_achievements: empty,
  get_related_posts: empty,
  increment_thread_view: empty,
  set_post_tags: setPostTags,
  get_shared_note_by_token: getSharedNoteByToken,
  import_shared_note: importSharedNote,
  get_my_shared_link: getMySharedLink,
  create_team: createTeam,
  // Team reads used by the team page. The other team writes
  // (invite_user_to_team, transfer_team_ownership, update_team_member_role)
  // stay unregistered: a stub would report a fake success.
  get_team_activity: empty,
  get_team_analytics: empty,
  get_team_contributors: empty,
  get_team_members_with_profiles: getTeamMembersWithProfiles,
};
