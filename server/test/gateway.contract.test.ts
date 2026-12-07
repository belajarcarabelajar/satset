import { describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import { RPC } from "../policy/rpc";
import { POLICY } from "../policy/tables";
import type { DbRequest } from "../policy/types";
import calls from "./fixtures/client-calls.json";
import expected from "./fixtures/expected-denials.json";
import { prodWithPendingDb } from "./d1Sqlite";

// Every client call from client-calls.json runs against seeded rows owned by
// A (blog author, owner of team T). A call may fail only when it is listed in
// expected-denials.json, with the status written there.

const A = "user-a";
const NEW_USER = "user-new";
const MOD = "user-mod";
const T = "team-t";
const NOW = "2026-01-01T00:00:00.000Z";
const DYN = "<dynamic>";

type Row = Record<string, unknown>;

const SEED: Record<string, Row[]> = {
  profiles: [
    {
      id: A,
      display_name: "Nama A",
      phone_number: "0812",
      avatar_url: "https://satset.belajarcarabelajar.com/api/storage/avatars/user-a/avatar.webp",
      encryption_salt: "salt-a",
      onboarding_completed: true,
      onboarding_completed_at: NOW,
      tour_completed: true,
      forum_role: "member",
      role: "user",
      is_banned: false,
      blog_role: "author",
      email: "a@example.com",
      password_hash: "hash-a",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: MOD,
      display_name: "Moderator",
      forum_role: "moderator",
      role: "user",
      is_banned: false,
      blog_role: "reader",
      email: "mod@example.com",
      password_hash: "hash-mod",
      created_at: NOW,
      updated_at: NOW,
    },
  ],
  notes: [
    {
      id: "note-1",
      user_id: A,
      title: "Judul",
      content: "Isi",
      pinned: false,
      labels: ["x"],
      archived: false,
      timestamp: 1,
      created_at: NOW,
      updated_at: NOW,
      encrypted: false,
      encryption_version: "v2",
    },
  ],
  notifications: [
    {
      id: "notif-1",
      user_id: A,
      type: "system",
      title: "Halo",
      message: "m",
      is_read: false,
      created_at: NOW,
      action_url: null,
      body: "b",
      reference_type: "note",
      reference_id: "note-1",
    },
  ],
  api_keys: [
    {
      id: "key-1",
      user_id: A,
      name: "kunci",
      created_at: NOW,
      last_used_at: null,
      revoked: false,
      token_hash: "hash",
      token_preview: "sk_1234",
      expires_at: null,
    },
  ],
  telegram_integrations: [
    { id: "tg-1", user_id: A, chat_id: 123, pairing_code: "PAIR", paired: false, bot_token_hint: null, created_at: NOW, photo_ocr_consent: 0 },
  ],
  telegram_inbox: [
    {
      id: "inbox-1",
      user_id: A,
      chat_id: 123,
      message_text: "pesan",
      telegram_message_id: 1,
      processed: false,
      created_at: NOW,
      generated_title: null,
      generated_labels: null,
    },
  ],
  onboarding_surveys: [{ id: "survey-1", user_id: A, user_role: "student", usage_goal: "notes", survey_version: 1, skipped: false, created_at: NOW }],
  user_achievements: [{ id: "ua-1", user_id: A, achievement_id: "ach-1", unlocked_at: NOW }],
  user_stats: [
    {
      id: "stats-1",
      user_id: A,
      display_name: "Nama A",
      avatar_url: null,
      total_notes: 1,
      total_characters: 3,
      total_words: 1,
      streak_days: 2,
      longest_streak: 2,
      current_level: 1,
      total_xp: 10,
      last_active_at: NOW,
      updated_at: NOW,
    },
  ],
  forum_read_status: [{ user_id: A, thread_id: "thread-1", last_read_at: NOW }],
  shared_notes: [
    {
      id: "share-1",
      note_id: "note-1",
      user_id: A,
      token: "tok",
      encrypted_content: "ct",
      nonce: "nonce",
      created_at: NOW,
      expires_at: null,
      view_count: 0,
      key_hex: null,
      visibility: "public",
      team_id: null,
    },
  ],
  subscriptions: [{ id: "sub-1", user_id: A, plan_tier: "free", status: "active", mode: "live", created_at: NOW, updated_at: NOW }],
  user_usage: [
    { id: "usage-1", user_id: A, metric_name: "ai_calls", usage_count: 1, period_type: "monthly", reset_at: NOW, created_at: NOW, updated_at: NOW },
  ],
  blog_posts: [
    {
      id: "post-1",
      title: "Judul",
      slug: "judul",
      content: "Isi",
      excerpt: "Ringkas",
      featured_image: null,
      author_id: A,
      category_id: "bcat-1",
      status: "published",
      published_at: NOW,
      meta_title: null,
      meta_description: null,
      deleted_at: null,
      updated_by: null,
      created_at: NOW,
      updated_at: NOW,
    },
  ],
  blog_categories: [{ id: "bcat-1", name: "Umum", slug: "umum", description: null, sort_order: 1, created_at: NOW }],
  blog_tags: [{ id: "tag-1", name: "tag", slug: "tag", created_at: NOW }],
  blog_post_tags: [{ post_id: "post-1", tag_id: "tag-1" }],
  forum_categories: [
    {
      id: "cat-1",
      name: "Umum",
      slug: "umum",
      description: "d",
      icon: "i",
      color: "c",
      is_restricted: false,
      thread_count: 1,
      sort_order: 1,
      created_at: NOW,
      updated_at: NOW,
    },
  ],
  forum_threads: [
    {
      id: "thread-1",
      category_id: "cat-1",
      user_id: A,
      title: "Judul",
      content: "Isi",
      is_pinned: false,
      is_locked: false,
      view_count: 0,
      reply_count: 1,
      last_reply_at: NOW,
      last_reply_by: A,
      created_at: NOW,
      updated_at: NOW,
      attachments: null,
    },
  ],
  forum_replies: [{ id: "reply-1", thread_id: "thread-1", user_id: A, content: "Balas", created_at: NOW, updated_at: NOW, attachments: null }],
  teams: [{ id: T, name: "Tim", owner_id: A, created_at: NOW, updated_at: NOW, logo_url: null, accent_color: null }],
  team_members: [{ id: "tm-1", team_id: T, user_id: A, role: "owner", created_at: NOW, updated_at: NOW }],
  team_audit_logs: [{ id: "tal-1", team_id: T, actor_id: A, action: "create", target_user_id: null, details: null, created_at: NOW }],
  achievements: [
    {
      id: "ach-1",
      slug: "first",
      title: "First",
      description: null,
      icon_name: "star",
      category: "notes",
      threshold: 1,
      xp_reward: 10,
      rarity: "common",
      created_at: NOW,
      target_stat: "total_notes",
    },
  ],
  weekly_challenges: [
    { id: "wc-1", title: "W", description: null, target_type: "notes", target_value: 3, xp_reward: 5, starts_at: NOW, ends_at: NOW, is_active: true, created_at: NOW },
  ],
  // migrations/0003_user_keys.sql, applied to production on 2026-11-10.
  user_keys: [
    {
      user_id: A,
      wrapped_dek_pass: "wrapped-pass-a",
      pass_salt: "pass-salt-a",
      kdf: "PBKDF2-SHA256",
      kdf_iterations: 600000,
      wrapped_dek_recovery: "wrapped-recovery-a",
      key_id: "key-a",
      migrated_at: null,
      created_at: NOW,
      updated_at: NOW,
      inbox_public_key: "inbox-pub-a",
      inbox_private_key_enc: "aXY=.Y3Q=",
      inbox_key_id: "inbox-key-a",
      inbox_key_created_at: NOW,
    },
  ],
  agent_inbox: [
    {
      id: "agent-inbox-1",
      user_id: A,
      api_key_id: "api-key-1",
      inbox_key_id: "inbox-key-a",
      envelope: "s1|p256|eph|salt|iv|ct",
      byte_size: 22,
      created_at: NOW,
    },
  ],
};

interface Extra {
  data?: Row;
  filters?: Row[];
  orderBy?: Row[];
  actor?: string;
}

// Realistic values for the `<dynamic>` parts, taken from the code at each call site.
// safeOrIlike (apps/web/src/lib/queryUtils.ts) double-quotes each pattern.
const orTitle = (other: string) => ({ op: "or", val: `title.ilike."%Judul%",${other}.ilike."%Judul%"` });
const DYNAMIC: Record<string, Extra> = {
  "apps/web/src/api/apiKeysApi.ts|api_keys|insert": {
    data: { user_id: A, token_hash: "hash-2", token_preview: "sk_5678", name: "kunci 2", expires_at: NOW },
  },
  "apps/web/src/api/notesApi.ts|notes|upsert": {
    data: {
      id: "note-1",
      user_id: A,
      title: "Judul baru",
      content: "Isi baru",
      timestamp: 2,
      pinned: true,
      labels: ["y"],
      archived: false,
      encrypted: false,
      encryption_version: "v2",
    },
  },
  "apps/web/src/api/notesApi.ts|notes|update": { data: { title: "Judul baru", content: "Isi baru", timestamp: 2 } },
  "apps/web/src/api/onboardingApi.ts|onboarding_surveys|upsert": {
    data: { user_id: A, user_role: "student", usage_goal: "notes", experience_level: "new", discovery_source: "friend", survey_version: 1, skipped: false },
  },
  "apps/web/src/components/forum/ForumSearch.tsx|forum_threads|select": { filters: [orTitle("content")] },
  "apps/web/src/components/note-editor/ShareNoteDialog.tsx|shared_notes|upsert": {
    data: {
      note_id: "note-1",
      token: "tok-2",
      encrypted_content: "ct-2",
      nonce: "nonce-2",
      user_id: A,
      expires_at: null,
      visibility: "team",
      team_id: T,
    },
  },
  "apps/web/src/pages/Community.tsx|user_stats|select": { orderBy: [{ column: "total_xp", ascending: false }] },
  "apps/web/src/pages/Community.tsx|user_stats|count": {
    // The caller's own stats (here lower than the seeded row) are the comparison values.
    filters: [{ op: "or", val: `total_xp.gt.5,and(total_xp.eq.5,last_active_at.gt.${NOW})` }],
  },
  "apps/web/src/pages/forum/ForumSearchResults.tsx|forum_threads|select": { filters: [orTitle("content")] },
  "apps/web/src/services/BlogService.ts|blog_posts|select": {
    filters: [orTitle("excerpt")],
    orderBy: [{ column: "updated_at", ascending: false }],
  },
  "apps/web/src/services/BlogService.ts|blog_posts|insert": {
    data: { title: "Baru", slug: "baru", content: "Isi", excerpt: "R", category_id: "bcat-1", status: "draft", meta_title: "M" },
  },
  "apps/web/src/services/BlogService.ts|blog_posts|update": { data: { title: "Ubah", content: "Isi ubah", status: "published", published_at: NOW } },
  "apps/web/src/services/BlogService.ts|blog_categories|insert": { data: { name: "Baru", slug: "baru", description: "d", sort_order: 2 } },
  "apps/web/src/services/BlogService.ts|blog_categories|update": { data: { name: "Ubah", description: "d2" } },
  // First setup on a device: the caller has no user_keys row yet (ACTOR below).
  "apps/web/src/hooks/useE2ee.ts|user_keys|insert": {
    data: {
      user_id: NEW_USER,
      wrapped_dek_pass: "wrapped-pass-new",
      pass_salt: "pass-salt-new",
      kdf: "PBKDF2-SHA256",
      kdf_iterations: 600000,
      wrapped_dek_recovery: "wrapped-recovery-new",
      key_id: "key-new",
    },
  },
  // Recovery rewraps both copies; a passphrase change sends the first four only.
  "apps/web/src/hooks/useE2ee.ts|user_keys|update": {
    data: {
      wrapped_dek_pass: "wrapped-pass-a2",
      pass_salt: "pass-salt-a2",
      kdf: "PBKDF2-SHA256",
      kdf_iterations: 600000,
      wrapped_dek_recovery: "wrapped-recovery-a2",
    },
  },
};

// The profile fallback insert runs for a user who has no profile row yet. The only
// forum_threads updates in ForumThread.tsx are pin and lock, which are moderator-only.
const ACTOR: Record<string, string> = {
  "apps/web/src/hooks/useAuth.ts|profiles|insert": NEW_USER,
  "apps/web/src/pages/forum/ForumThread.tsx|forum_threads|update": MOD,
  "apps/web/src/hooks/useE2ee.ts|user_keys|insert": NEW_USER,
};

interface TableCall {
  file: string;
  table: string;
  action: string;
  columns: string[];
}

interface RpcCall {
  file: string;
  rpc: string;
  action: string;
  columns: string[];
}

interface Denial {
  file: string;
  table?: string;
  rpc?: string;
  action: string;
  columns?: string[];
  status: number;
  reason: string;
}

const denials = (expected as { denials: Denial[] }).denials;

function denialFor(file: string, name: string, action: string, columns: string[]): Denial | undefined {
  return denials.find(
    (d) =>
      d.file === file &&
      (d.table ?? d.rpc) === name &&
      d.action === action &&
      (d.columns === undefined || d.columns.join() === columns.join()),
  );
}

function sqlValue(val: unknown): unknown {
  if (typeof val === "boolean") return val ? 1 : 0;
  if (val !== null && typeof val === "object") return JSON.stringify(val);
  return val;
}

async function seed(): Promise<DbPort> {
  const db = prodWithPendingDb();
  for (const [table, rows] of Object.entries(SEED)) {
    for (const row of rows) {
      const cols = Object.keys(row);
      await db
        .prepare(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
        .bind(...cols.map((c) => sqlValue(row[c])))
        .run();
    }
  }
  return db;
}

const isPlain = (col: string) => /^[A-Za-z0-9_]+$/.test(col);
const isFieldOnly = (col: string) => col === "*" || col.includes("(") || col.includes(":");

/** eq (or `is` for null) on the seeded value, so the filter matches A's row. */
function filterOn(table: string, col: string): Row | null {
  if (col.includes(".")) return { col, op: "eq", val: "tag-1" };
  const val = SEED[table]?.[0]?.[col];
  if (val === undefined || (val !== null && typeof val === "object")) return null;
  return val === null ? { col, op: "is", val: null } : { col, op: "eq", val };
}

function buildRequest(call: TableCall): { req: DbRequest; actor: string } {
  const key = `${call.file}|${call.table}|${call.action}`;
  const extra = call.columns.includes(DYN) ? (DYNAMIC[key] ?? {}) : {};
  const policy = POLICY[call.table];
  const settable = new Set([...(policy?.write ?? []), ...Object.keys(policy?.forced ?? {})]);
  const plain = call.columns.filter(isPlain);
  const seedRow = SEED[call.table]?.[0] ?? {};
  const req: DbRequest = { table: call.table, action: call.action, filters: [], data: null, orderBy: null, range: null, limit: null };

  if (call.action === "select" || call.action === "count") {
    const fields = call.columns.filter((c) => c !== DYN && !c.includes(".") && (isPlain(c) || isFieldOnly(c)));
    req.fields = fields.length > 0 ? fields.join(", ") : "*";
    req.filters = [...plain.map((c) => filterOn(call.table, c)), ...call.columns.filter((c) => c.includes(".") && !c.includes("(")).map((c) => filterOn(call.table, c))].filter(Boolean);
    req.orderBy = extra.orderBy ?? null;
  } else if (call.action === "insert" || call.action === "upsert") {
    const data: Row = {};
    for (const col of plain) {
      const fresh = call.action === "insert" && (policy?.pk ?? []).includes(col);
      data[col] = fresh ? `new-${call.table}` : seedRow[col];
    }
    req.data = { ...data, ...extra.data };
  } else if (call.action === "update") {
    const data: Row = {};
    for (const col of plain.filter((c) => settable.has(c))) data[col] = seedRow[col];
    req.data = { ...data, ...extra.data };
    req.filters = plain.filter((c) => !settable.has(c)).map((c) => filterOn(call.table, c));
  } else if (call.action === "delete") {
    req.filters = plain.map((c) => filterOn(call.table, c)).filter(Boolean);
  }
  if (extra.filters) req.filters = [...(req.filters as Row[]), ...extra.filters];
  return { req, actor: ACTOR[`${call.file}|${call.table}|${call.action}`] ?? A };
}

function assertAllowed(action: string, status: number, body: unknown) {
  if (action === "select") {
    expect(status).toBe(200);
    expect((body as unknown[]).length).toBeGreaterThan(0);
  } else if (action === "count") {
    expect(status).toBe(200);
    expect(body as number).toBeGreaterThan(0);
  } else if (action === "insert" || action === "upsert") {
    expect(status).toBe(201);
  } else {
    expect(status).toBe(200);
    expect((body as { count: number }).count).toBeGreaterThan(0);
  }
}

const tableCalls = (calls as { calls: TableCall[] }).calls;
const rpcCalls = (calls as { rpc: RpcCall[] }).rpc;

describe("client contract: table calls", () => {
  test("the fixture is not empty", () => {
    expect(tableCalls.length).toBeGreaterThan(100);
    expect(rpcCalls.length).toBeGreaterThan(10);
  });

  tableCalls.forEach((call, index) => {
    const name = `#${index} ${call.file.replace("apps/web/src/", "")} ${call.table}.${call.action} [${call.columns.join(", ")}]`;
    test(name, async () => {
      const db = await seed();
      const { req, actor } = buildRequest(call);
      const res = await handleDb(req, { id: actor }, db);
      const denial = denialFor(call.file, call.table, call.action, call.columns);
      if (denial) {
        expect(res.status).toBe(denial.status);
        return;
      }
      if (res.status >= 300) throw new Error(`${name}: ${res.status} ${JSON.stringify(res.body)}`);
      assertAllowed(call.action, res.status, res.body);
    });
  });
});

// Arguments the client sends to RPCs that need them; the seeded share row is public and never expires.
const V3 = "v3|key-1|aXY=|Y3Q=";
const RPC_ARGS: Record<string, Record<string, unknown>> = {
  get_shared_note_by_token: { token_val: "tok" },
  get_my_shared_link: { p_note_id: "note-1" },
  import_shared_note: { p_token: "tok", p_title: V3, p_content: V3 },
  set_post_tags: { p_post_id: "post-1", p_tag_ids: ["tag-1"] },
  get_team_members_with_profiles: { p_team_id: T },
};

describe("client contract: rpc calls", () => {
  for (const call of rpcCalls) {
    test(`${call.file.replace("apps/web/src/", "")} rpc ${call.rpc}`, async () => {
      const denial = denialFor(call.file, call.rpc, "rpc", call.columns);
      expect(Object.hasOwn(RPC, call.rpc) || denial !== undefined).toBe(true);
      const db = await seed();
      const res = await handleDb({ action: "rpc", fn: call.rpc, args: RPC_ARGS[call.rpc] ?? {} }, { id: A }, db);
      expect(res.status).toBe(denial ? denial.status : 200);
    });
  }
});

describe("expected denials", () => {
  test("every denial names a call in the fixture and gives a reason", () => {
    for (const d of denials) {
      expect(d.reason.length).toBeGreaterThan(20);
      const match = d.rpc
        ? rpcCalls.some((c) => c.file === d.file && c.rpc === d.rpc)
        : tableCalls.some((c) => c.file === d.file && c.table === d.table && c.action === d.action && c.columns.join() === (d.columns ?? []).join());
      expect(`${d.file} ${d.table ?? d.rpc}: ${match}`).toBe(`${d.file} ${d.table ?? d.rpc}: true`);
    }
  });
});
