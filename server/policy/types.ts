import type { DbPort } from "../db/port";

/**
 * One scope rule. A table operation lists several atoms combined with OR:
 * - `owner`: rows whose `col` equals the caller id; on insert the server writes the caller id into `col`.
 * - `public`: anyone, including anonymous callers (they still need the op in `TablePolicy.anon`).
 * - `authed`: any signed-in caller.
 * - `teamMember`: caller belongs to the team in `teamCol` (implemented in T5).
 * - `role`: the caller's own `profiles.<col>` is one of `anyOf`, read from the database on every call.
 */
export type Atom =
  | { kind: "owner"; col: string }
  | { kind: "public" }
  | { kind: "authed" }
  | { kind: "teamMember"; teamCol: string; roles?: string[] }
  | { kind: "role"; col: "blog_role" | "forum_role" | "role"; anyOf: string[] };

export type DbOp = "select" | "count" | "insert" | "update" | "upsert" | "delete";

export interface TablePolicy {
  pk: string[];
  /** Columns a signed-in caller may select, filter and order by. */
  read: string[];
  /** Columns an anonymous caller may read; defaults to `read`. */
  publicRead?: string[];
  /** Columns a client may set. pk, owner and `forced` columns are handled by the server instead. */
  write: string[];
  /** Server-set on insert, client values ignored. A forced `updated_at` is also refreshed on update. */
  forced?: Record<string, "uid" | "now">;
  maxLimit: number;
  ops: Partial<Record<DbOp, Atom[]>>;
  /** Operations allowed without a session. */
  anon?: Array<"select" | "count">;
}

/**
 * A PostgREST embedded-resource filter the gateway answers on reads: `eq` or
 * `in` on the embedded column becomes
 * `<pk> IN (SELECT <fk> FROM <table> WHERE <col> ...)` on the parent table.
 */
export interface EmbedFilter {
  /** Link table that holds the rows. */
  table: string;
  /** Column of the link table that points at the parent row. */
  fk: string;
  /** Column of the link table the client filters on. */
  col: string;
  /** Parent column `fk` refers to. */
  pk: string;
}

/** Embedded filters by the column name the client sends, such as `blog_post_tags.tag_id`. */
export type EmbedFilters = Readonly<Record<string, EmbedFilter>>;

export interface Actor {
  id: string;
  /** Set by the Pages wrapper when the id matches the CREATOR_USER_ID secret. */
  creator?: boolean;
}

/** Body of POST /api/db as sent by the client shim. Every field is untrusted. */
export interface DbRequest {
  table?: unknown;
  action?: unknown;
  filters?: unknown;
  data?: unknown;
  orderBy?: unknown;
  range?: unknown;
  limit?: unknown;
  fields?: unknown;
  count?: unknown;
  fn?: unknown;
  args?: unknown;
}

export interface DbResult {
  status: number;
  body: unknown;
  count?: number;
}

export type RpcHandler = (args: Record<string, unknown>, actor: Actor, db: DbPort) => Promise<unknown>;

export class PolicyError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PolicyError";
  }
}
