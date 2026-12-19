import { SCOPE_INBOX, SCOPE_NOTES_READ } from "../auth/apiKey";
import { DEFAULT_PROFILE_ROLES } from "../auth/googleLink";
import { NOTE_V3_COLUMNS } from "./e2ee";
import type { Atom, EmbedFilters, TablePolicy } from "./types";

// One entry per production table (server/test/prod-schema.sql), grouped as in
// the approved design: own rows, profile, read-only, blog, forum, team,
// catalog, closed. A closed table is listed with no operations, so every
// request for it is refused with 403.

/** T5 additions to TablePolicy, kept here because types.ts belongs to T4. */
export interface TableRules extends TablePolicy {
  /**
   * Columns set to the caller's id on every insert, upsert and update; client
   * values for them are dropped, never rejected.
   */
  stamped?: Record<string, "uid">;
  /** Row filter the `public` atom applies; without it `public` grants every row. */
  publicRows?: Array<{ col?: string; op: string; val: unknown }>;
  /** Constant values the server writes on insert; client values for these columns are dropped. */
  insertDefaults?: Record<string, string | number | null>;
  /**
   * Columns an update may set only when the caller holds `role`, whatever row
   * scope granted the update; otherwise the whole update is refused with 403.
   */
  roleColumns?: { cols: string[]; role: Extract<Atom, { kind: "role" }> };
  /**
   * Columns that must hold v3 ciphertext on insert, upsert and update once the
   * caller's `user_keys.migrated_at` is set; otherwise the write is 409.
   */
  v3Columns?: readonly string[];
  /** Checks on columns an insert, upsert or update sets; see `RefGuard`. */
  refGuards?: RefGuard[];
  /** Columns only an insert may set; an update or upsert that sets one, even to its current value, is refused with 403. */
  insertOnly?: readonly string[];
  /** Values an insert, upsert or update may not write into a column; such a write is refused with 403. */
  forbiddenValues?: Record<string, readonly string[]>;
  /** Embedded-resource filters a select or count applies; any other embedded column is ignored on reads. */
  embedFilters?: EmbedFilters;
  /** Per-column value checks; see `ValueCheck`. */
  valueChecks?: Record<string, ValueCheck>;
  /** Insert and upsert of rows whose `id` does not exist yet count against the Free plan's note limit. */
  freeNoteLimit?: true;
  /**
   * Owner column kept out of `read` so other users' ids never reach the client.
   * Every row a select or a write with RETURNING sends back carries
   * `is_mine`, true only when a signed-in caller's id equals `col`.
   */
  mine?: { col: string };
  /**
   * Owner column of the author card: a select that names a `profiles` embed gets
   * `profiles: { display_name, avatar_url }` of that owner (or null), read on the
   * server. The embed's own column list and fk hint are ignored.
   */
  author?: { col: string };
  /**
   * Category card: a select that names a top-level `<table>(...)` embed (any fk
   * hint) gets `<table>: {...}` of the row whose id is in `col` (or null), holding
   * the requested columns that `POLICY[table].read` allows; others are ignored.
   * The lookup checks columns only, not `POLICY[table]`'s row scope, so use it
   * only for a table every reader of this one may read in full.
   */
  category?: { col: string; table: string };
}

/**
 * Returns an error message for a value the column must not hold, or null.
 * Runs on every insert and upsert row (an omitted column arrives as
 * `undefined`, so a check can make it required) and on updates that set it.
 * A message makes the write 400 `bad_value`.
 */
export type ValueCheck = (value: unknown, now: number) => string | null;

const API_KEY_MAX_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
// The web app computes now + 90 days on the device, whose clock may run a little ahead.
const CLOCK_SKEW_MS = 10 * 60 * 1000;

// An omitted scope takes the column default, inbox (migrations/0011_api_key_scope.sql).
const API_KEY_SCOPES: readonly unknown[] = [SCOPE_INBOX, SCOPE_NOTES_READ];
const apiKeyScope: ValueCheck = (value) =>
  value === undefined || API_KEY_SCOPES.includes(value) ? null : `scope must be ${SCOPE_INBOX} or ${SCOPE_NOTES_READ}`;

const apiKeyExpiry: ValueCheck = (value, now) => {
  // Null means a key that never expires.
  if (typeof value !== "string" || value === "") return `expires_at is required, at most ${API_KEY_MAX_DAYS} days ahead`;
  const at = Date.parse(value);
  if (Number.isNaN(at)) return "expires_at is not a valid date";
  if (at > now + API_KEY_MAX_DAYS * DAY_MS + CLOCK_SKEW_MS) return `expires_at is more than ${API_KEY_MAX_DAYS} days ahead`;
  return null;
};

// satset: the URL an upload writes (getPublicUrl on the production origin).
// media: URLs from the old storage host, still in older rows. lh3: Google profile pictures.
const AVATAR_HOSTS = new Set(["satset.belajarcarabelajar.com", "media.belajarcarabelajar.com", "lh3.googleusercontent.com"]);

const avatarUrl: ValueCheck = (value) => {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !URL.canParse(value)) return "avatar_url must be an https URL";
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return "avatar_url must be an https URL";
  if (!AVATAR_HOSTS.has(url.hostname)) return "avatar_url host is not allowed";
  return null;
};

/**
 * Refuses with 403 a write that sets `col` to the `id` of a `ref` row whose
 * `flag` is 1, unless the caller holds `unless`; or, with `teamMember`, to a
 * team the caller does not belong to (the team owner counts). Absent or null
 * values are not checked.
 */
export type RefGuard =
  | { col: string; ref: string; flag: string; unless: Extract<Atom, { kind: "role" }> }
  | { col: string; teamMember: true };

const DEFAULT_MAX_LIMIT = 500;

const owner = (col: string): Atom[] => [{ kind: "owner", col }];
const authed: Atom[] = [{ kind: "authed" }];
const team = (teamCol: string, roles?: string[]): Atom => ({ kind: "teamMember", teamCol, ...(roles ? { roles } : {}) });
const teamAdmin = (teamCol: string): Atom[] => [team(teamCol, ["owner", "admin"])];
const blogEditor: Atom[] = [{ kind: "role", col: "blog_role", anyOf: ["author", "admin"] }];
const forumModerator: Extract<Atom, { kind: "role" }> = { kind: "role", col: "forum_role", anyOf: ["moderator", "admin"] };

/** Own-rows table: every listed op is limited to rows whose `col` is the caller. */
function ownRows(col: string, ops: Array<keyof TablePolicy["ops"]>): TablePolicy["ops"] {
  return Object.fromEntries(ops.map((op) => [op, owner(col)]));
}

function readOnly(atoms: Atom[]): TablePolicy["ops"] {
  return { select: atoms, count: atoms };
}

function closed(pk: string[]): TableRules {
  return { pk, read: [], write: [], maxLimit: DEFAULT_MAX_LIMIT, ops: {} };
}

// migrations/0008_agent_inbox.sql. The web app writes the inbox keypair; the
// private key is encrypted with the data key, so the server never unwraps it.
const INBOX_KEY_COLUMNS = ["inbox_public_key", "inbox_private_key_enc", "inbox_key_id", "inbox_key_created_at"];

const NOTE_COLUMNS = [
  "id",
  "user_id",
  "title",
  "content",
  "pinned",
  "labels",
  "archived",
  "timestamp",
  "created_at",
  "updated_at",
  "encrypted",
  "encryption_version",
];

const BLOG_POST_COLUMNS = [
  "id",
  "title",
  "slug",
  "content",
  "excerpt",
  "featured_image",
  "category_id",
  "status",
  "published_at",
  "meta_title",
  "meta_description",
  "deleted_at",
  "created_at",
  "updated_at",
];

// Anonymous and non-author readers see only published, non-deleted posts.
const PUBLISHED_POSTS = [
  { col: "status", op: "eq", val: "published" },
  { col: "deleted_at", op: "is", val: null },
];

const FORUM_THREAD_COLUMNS = [
  "id",
  "category_id",
  "title",
  "content",
  "is_pinned",
  "is_locked",
  "view_count",
  "reply_count",
  "last_reply_at",
  "created_at",
  "updated_at",
  "attachments",
];

export const POLICY: Record<string, TableRules> = {
  // Own rows
  notes: {
    pk: ["id"],
    read: NOTE_COLUMNS,
    write: ["title", "content", "pinned", "labels", "archived", "timestamp", "encrypted", "encryption_version"],
    forced: { user_id: "uid", created_at: "now", updated_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "insert", "update", "upsert", "delete"]),
    v3Columns: NOTE_V3_COLUMNS,
    freeNoteLimit: true,
  },
  // migrations/0003_user_keys.sql. No upsert or delete: a second device must not
  // replace the key the first one uses, so a second insert is 409.
  user_keys: {
    pk: ["user_id"],
    read: [
      "user_id",
      "wrapped_dek_pass",
      "pass_salt",
      "kdf",
      "kdf_iterations",
      "wrapped_dek_recovery",
      "key_id",
      "migrated_at",
      "created_at",
      "updated_at",
      ...INBOX_KEY_COLUMNS,
    ],
    // migrated_at is written only by the e2ee_complete_migration RPC.
    write: ["wrapped_dek_pass", "pass_salt", "kdf", "kdf_iterations", "wrapped_dek_recovery", "key_id", ...INBOX_KEY_COLUMNS],
    forced: { created_at: "now", updated_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "insert", "update"]),
  },
  notifications: {
    pk: ["id"],
    read: ["id", "user_id", "type", "title", "message", "is_read", "created_at", "action_url", "body", "reference_type", "reference_id"],
    write: ["is_read", "title", "reference_type", "reference_id"],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "update", "delete"]),
  },
  api_keys: {
    pk: ["id"],
    // token_hash is written once by the client and never read back.
    read: ["id", "user_id", "name", "created_at", "last_used_at", "revoked", "token_preview", "expires_at", "scope"],
    write: ["name", "token_hash", "token_preview", "expires_at", "revoked", "scope"],
    // A key's scope is what the user agreed to when it was shown once; widening it later would not be.
    insertOnly: ["scope"],
    forced: { created_at: "now" },
    insertDefaults: { revoked: 0 },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "insert", "update", "delete"]),
    valueChecks: { expires_at: apiKeyExpiry, scope: apiKeyScope },
  },
  telegram_integrations: {
    pk: ["id"],
    read: ["id", "user_id", "chat_id", "pairing_code", "paired", "bot_token_hint", "created_at", "photo_ocr_consent"],
    // Only the server creates codes (telegram-pairing-code) and pairs chats (telegram-webhook);
    // a client that could write paired or chat_id could attach any Telegram chat to its account.
    write: ["photo_ocr_consent"],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "update", "delete"]),
  },
  telegram_inbox: {
    pk: ["id"],
    read: [
      "id",
      "user_id",
      "chat_id",
      "message_text",
      "telegram_message_id",
      "processed",
      "created_at",
      "generated_title",
      "generated_labels",
    ],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "delete"]),
  },
  // migrations/0008_agent_inbox.sql. Only POST /api/agent/inbox writes rows; the
  // web app imports them after unlock and deletes each one once its note is saved.
  agent_inbox: {
    pk: ["id"],
    read: ["id", "user_id", "api_key_id", "inbox_key_id", "envelope", "byte_size", "created_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "delete"]),
  },
  onboarding_surveys: {
    pk: ["id"],
    read: [
      "id",
      "user_id",
      "user_role",
      "user_role_other",
      "usage_goal",
      "usage_goal_other",
      "experience_level",
      "discovery_source",
      "discovery_source_other",
      "survey_version",
      "skipped",
      "created_at",
    ],
    write: [
      "user_role",
      "user_role_other",
      "usage_goal",
      "usage_goal_other",
      "experience_level",
      "discovery_source",
      "discovery_source_other",
      "survey_version",
      "skipped",
    ],
    forced: { created_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "insert", "update", "upsert"]),
  },
  // Earned and computed on the server; the client only reads them.
  user_achievements: {
    pk: ["id"],
    read: ["id", "user_id", "achievement_id", "unlocked_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(owner("user_id")),
  },
  user_stats: {
    pk: ["id"],
    read: [
      "id",
      "user_id",
      "display_name",
      "avatar_url",
      "total_notes",
      "total_characters",
      "total_words",
      "streak_days",
      "longest_streak",
      "current_level",
      "total_xp",
      "last_active_at",
      "updated_at",
    ],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    // Community leaderboard (owner decision 2026-11-09): any signed-in user reads every row.
    ops: readOnly([...owner("user_id"), ...authed]),
  },
  forum_read_status: {
    pk: ["user_id", "thread_id"],
    read: ["user_id", "thread_id", "last_read_at"],
    write: ["last_read_at"],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "insert", "update", "upsert", "delete"]),
  },
  note_import_log: {
    pk: ["id"],
    read: ["id", "user_id", "imported_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(owner("user_id")),
  },
  deleted_notes: {
    pk: ["id"],
    read: ["id", "note_id", "user_id", "title", "deleted_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(owner("user_id")),
  },
  shared_notes: {
    pk: ["id"],
    // key_hex is neither readable nor writable: the share key travels only in the link fragment.
    read: ["id", "note_id", "user_id", "token", "encrypted_content", "nonce", "created_at", "expires_at", "view_count", "visibility", "team_id"],
    write: ["note_id", "token", "encrypted_content", "nonce", "expires_at", "visibility", "team_id"],
    forced: { created_at: "now" },
    insertDefaults: { view_count: 0 },
    refGuards: [{ col: "team_id", teamMember: true }],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: ownRows("user_id", ["select", "count", "insert", "update", "upsert", "delete"]),
  },

  // Profile
  profiles: {
    pk: ["id"],
    // password_hash is never readable or writable through /api/db.
    read: [
      "id",
      "display_name",
      "phone_number",
      "created_at",
      "updated_at",
      "encryption_salt",
      "onboarding_completed",
      "onboarding_completed_at",
      "avatar_url",
      "forum_role",
      "tour_completed",
      "role",
      "is_banned",
      "blog_role",
      "email",
    ],
    write: [
      "display_name",
      "phone_number",
      "avatar_url",
      "encryption_salt",
      "onboarding_completed",
      "onboarding_completed_at",
      "tour_completed",
    ],
    forced: { created_at: "now", updated_at: "now" },
    insertDefaults: { ...DEFAULT_PROFILE_ROLES },
    maxLimit: DEFAULT_MAX_LIMIT,
    // No upsert: the client saves profiles with update (AC-12).
    ops: ownRows("id", ["select", "count", "insert", "update"]),
    valueChecks: { avatar_url: avatarUrl },
  },

  // Read-only for the owner; only the server writes them (T3).
  subscriptions: {
    pk: ["id"],
    read: [
      "id",
      "user_id",
      "creem_customer_id",
      "creem_subscription_id",
      "creem_product_id",
      "plan_tier",
      "status",
      "current_period_start",
      "current_period_end",
      "cancel_at_period_end",
      "canceled_at",
      "metadata",
      "created_at",
      "updated_at",
      "mode",
      "failed_payment_attempts",
    ],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(owner("user_id")),
  },
  user_usage: {
    pk: ["id"],
    read: ["id", "user_id", "metric_name", "usage_count", "period_type", "reset_at", "created_at", "updated_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(owner("user_id")),
  },

  // Blog
  blog_posts: {
    pk: ["id"],
    read: BLOG_POST_COLUMNS,
    publicRead: BLOG_POST_COLUMNS,
    // A getter, so every request compares published_at with the current time
    // (ISO strings, compared the way a .lte() filter compares them).
    get publicRows() {
      return [...PUBLISHED_POSTS, { op: "or", val: `published_at.is.null,published_at.lte.${new Date().toISOString()}` }];
    },
    write: [
      "title",
      "slug",
      "content",
      "excerpt",
      "featured_image",
      "category_id",
      "status",
      "published_at",
      "meta_title",
      "meta_description",
      "deleted_at",
    ],
    forced: { author_id: "uid", created_at: "now", updated_at: "now" },
    stamped: { updated_by: "uid" },
    mine: { col: "author_id" },
    author: { col: "author_id" },
    // Posts by tag through the link table; the row scope still applies, so a tag never reveals a draft.
    embedFilters: { "blog_post_tags.tag_id": { table: "blog_post_tags", fk: "post_id", col: "tag_id", pk: "id" } },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      select: [{ kind: "role", col: "blog_role", anyOf: ["admin"] }, ...owner("author_id"), { kind: "public" }],
      count: [{ kind: "role", col: "blog_role", anyOf: ["admin"] }, ...owner("author_id"), { kind: "public" }],
      insert: blogEditor,
      update: blogEditor,
      delete: blogEditor,
    },
    anon: ["select", "count"],
  },
  blog_categories: {
    pk: ["id"],
    read: ["id", "name", "slug", "description", "sort_order", "created_at"],
    write: ["name", "slug", "description", "sort_order"],
    forced: { created_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: { ...readOnly([{ kind: "public" }]), insert: blogEditor, update: blogEditor, delete: blogEditor },
    anon: ["select", "count"],
  },
  blog_tags: {
    pk: ["id"],
    read: ["id", "name", "slug", "created_at"],
    write: ["name", "slug"],
    forced: { created_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: { ...readOnly([{ kind: "public" }]), insert: blogEditor, update: blogEditor, delete: blogEditor },
    anon: ["select", "count"],
  },
  // Blog editors only: the rows carry post ids, so a public read would list draft and
  // scheduled posts. The web client never reads this table directly.
  blog_post_tags: {
    pk: ["post_id", "tag_id"],
    read: ["post_id", "tag_id"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: { ...readOnly(blogEditor), insert: blogEditor, delete: blogEditor },
  },

  // Forum: any signed-in user reads; authors write their own rows; moderators also delete.
  forum_categories: {
    pk: ["id"],
    read: ["id", "name", "slug", "description", "icon", "color", "is_restricted", "thread_count", "sort_order", "created_at", "updated_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(authed),
  },
  forum_threads: {
    pk: ["id"],
    read: FORUM_THREAD_COLUMNS,
    write: ["category_id", "title", "content", "attachments", "is_pinned", "is_locked"],
    forced: { created_at: "now", updated_at: "now" },
    mine: { col: "user_id" },
    author: { col: "user_id" },
    category: { col: "category_id", table: "forum_categories" },
    insertDefaults: { is_pinned: 0, is_locked: 0, view_count: 0, reply_count: 0 },
    roleColumns: { cols: ["is_pinned", "is_locked"], role: forumModerator },
    refGuards: [{ col: "category_id", ref: "forum_categories", flag: "is_restricted", unless: forumModerator }],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      ...readOnly(authed),
      insert: owner("user_id"),
      update: [...owner("user_id"), forumModerator],
      delete: [...owner("user_id"), forumModerator],
    },
  },
  forum_replies: {
    pk: ["id"],
    read: ["id", "thread_id", "content", "created_at", "updated_at", "attachments"],
    write: ["thread_id", "content", "attachments"],
    forced: { created_at: "now", updated_at: "now" },
    mine: { col: "user_id" },
    author: { col: "user_id" },
    refGuards: [{ col: "thread_id", ref: "forum_threads", flag: "is_locked", unless: forumModerator }],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      ...readOnly(authed),
      insert: owner("user_id"),
      update: owner("user_id"),
      delete: [...owner("user_id"), forumModerator],
    },
  },

  // Team: members read, team owner and admins write. Teams and their owner
  // rows are created only by the create_team RPC, which requires the Team plan.
  teams: {
    pk: ["id"],
    read: ["id", "name", "owner_id", "created_at", "updated_at", "logo_url", "accent_color"],
    write: ["name", "logo_url", "accent_color"],
    forced: { created_at: "now", updated_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      ...readOnly([...owner("owner_id"), team("id")]),
      update: [...owner("owner_id"), ...teamAdmin("id")],
      delete: owner("owner_id"),
    },
  },
  team_members: {
    pk: ["id"],
    read: ["id", "team_id", "user_id", "role", "created_at", "updated_at"],
    write: ["team_id", "user_id", "role"],
    forced: { created_at: "now", updated_at: "now" },
    forbiddenValues: { role: ["owner"] },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      ...readOnly([team("team_id")]),
      insert: teamAdmin("team_id"),
      // A member may leave; the team owner and admins may remove anyone.
      delete: [...owner("user_id"), ...teamAdmin("team_id")],
    },
  },
  team_invites: {
    pk: ["id"],
    read: ["id", "team_id", "inviter_id", "invitee_email", "invitee_id", "role", "status", "created_at", "responded_at", "expires_at"],
    write: ["team_id", "invitee_email", "invitee_id", "role", "status", "responded_at", "expires_at"],
    forced: { inviter_id: "uid", created_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      ...readOnly([team("team_id")]),
      insert: teamAdmin("team_id"),
      update: teamAdmin("team_id"),
      delete: teamAdmin("team_id"),
    },
  },
  team_notes: {
    pk: ["id"],
    read: ["id", "team_id", "note_id", "shared_by", "visibility", "created_at"],
    write: ["team_id", "note_id", "visibility"],
    forced: { shared_by: "uid", created_at: "now" },
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: {
      ...readOnly([team("team_id")]),
      insert: teamAdmin("team_id"),
      update: teamAdmin("team_id"),
      delete: teamAdmin("team_id"),
    },
  },
  // Audit trail: readable by members, written only by the server.
  team_audit_logs: {
    pk: ["id"],
    read: ["id", "team_id", "actor_id", "action", "target_user_id", "details", "created_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly([team("team_id")]),
  },

  // Catalog: any signed-in user reads, only the server writes.
  achievements: {
    pk: ["id"],
    read: ["id", "slug", "title", "description", "icon_name", "category", "threshold", "xp_reward", "rarity", "created_at", "target_stat"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(authed),
  },
  weekly_challenges: {
    pk: ["id"],
    read: ["id", "title", "description", "target_type", "target_value", "xp_reward", "starts_at", "ends_at", "is_active", "created_at"],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(authed),
  },
  challenge_templates: {
    pk: ["id"],
    read: [
      "id",
      "title",
      "description",
      "target_type",
      "min_target",
      "max_target",
      "min_xp",
      "max_xp",
      "frequency",
      "difficulty",
      "is_enabled",
      "created_at",
    ],
    write: [],
    maxLimit: DEFAULT_MAX_LIMIT,
    ops: readOnly(authed),
  },

  // Closed: server-only or unused tables.
  audit_logs: closed(["id"]),
  admin_slow_queries: closed([]),
  ai_cache: closed(["id"]),
  discounts: closed(["id"]),
  subscription_webhook_logs: closed(["id"]),
  active_api_keys: closed([]),
  shared_note_access_log: closed(["id"]),
  shared_note_views: closed(["id"]),
  forum_xp_tracking: closed(["id"]),
  telegram_updates: closed(["update_id"]),
  storage: closed(["bucket", "path"]),
  // Rate-limit counter of the agent inbox endpoint (migrations/0008_agent_inbox.sql).
  api_key_rate: closed(["api_key_id"]),
  // Login, signup and account rate-limit counters (migrations/0009_auth_rate.sql); server-only.
  auth_rate: closed(["bucket"]),
};
