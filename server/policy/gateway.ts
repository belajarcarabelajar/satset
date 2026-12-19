// Deny-by-default gateway behind POST /api/db. Table and column names come
// only from POLICY; request values are always bound parameters.
import { assertNoteLimit } from "../billing/plan";
import type { DbPort } from "../db/port";
import { DetailedPolicyError, guardV3Write } from "./e2ee";
import { PUBLIC_RPC, RPC } from "./rpc";
import { roleQuery, teamMemberCondition, type RoleAtom, type TeamAtom } from "./scope";
import {
  compileFields,
  compileFilters,
  compileLimit,
  compileOrder,
  formatRow,
  quoteIdent,
  splitTopLevel,
  toColumnValue,
  whereClause,
  type Fragment,
} from "./sql";
import { POLICY, type RefGuard, type TableRules, type ValueCheck } from "./tables";
import { PolicyError, type Actor, type Atom, type DbOp, type DbRequest, type DbResult } from "./types";

const OPS: readonly string[] = ["select", "count", "insert", "update", "upsert", "delete"] satisfies DbOp[];

/** `rows`: the row matches any owner column, any team atom, or (with `publicRows`) the policy's public filter. */
type Scope = { kind: "all" } | { kind: "rows"; ownerCols: string[]; teams: TeamAtom[]; publicRows: boolean };

interface Call {
  table: string;
  policy: TableRules;
  scope: Scope;
  actor: Actor | null;
  req: DbRequest;
  db: DbPort;
  now: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOp(action: string): action is DbOp {
  return OPS.includes(action);
}

function requireActor(actor: Actor | null): Actor {
  if (!actor) throw new PolicyError(401, "unauthorized", "Unauthorized");
  return actor;
}

async function hasRole(db: DbPort, actorId: string, atom: RoleAtom): Promise<boolean> {
  const query = roleQuery(atom, actorId);
  return (await db.prepare(query.sql).bind(...query.params).first()) !== null;
}

/** Runs before the write and whatever rows the scope matches, like `roleColumns`. */
async function assertRefsAllowed(db: DbPort, actor: Actor, rows: Record<string, unknown>[], guards: RefGuard[]): Promise<void> {
  for (const guard of guards) {
    for (const row of rows) {
      const val = row[guard.col];
      if (val === undefined || val === null) continue;
      if ("teamMember" in guard) {
        const cond = teamMemberCondition({ kind: "teamMember", teamCol: guard.col }, actor.id);
        const member = await db
          .prepare(`SELECT 1 FROM (SELECT ? AS ${quoteIdent(guard.col)}) WHERE ${cond.sql}`)
          .bind(toColumnValue(val), ...cond.params)
          .first();
        if (!member) throw new PolicyError(403, "row_forbidden", `Not a member of this team: ${guard.col}`);
        continue;
      }
      const flagged = await db
        .prepare(`SELECT 1 FROM ${quoteIdent(guard.ref)} WHERE "id" = ? AND ${quoteIdent(guard.flag)} = 1`)
        .bind(toColumnValue(val))
        .first();
      if (flagged && !(await hasRole(db, actor.id, guard.unless))) {
        throw new PolicyError(403, "row_forbidden", `Not allowed: ${guard.ref}.${guard.flag}`);
      }
    }
  }
}

/** An update checks only the columns it sets; an insert or upsert row checks every column, sent or not. */
function assertValues(rows: Record<string, unknown>[], checks: Record<string, ValueCheck>, isUpdate: boolean): void {
  const now = Date.now();
  for (const row of rows) {
    for (const [col, check] of Object.entries(checks)) {
      if (isUpdate && row[col] === undefined) continue;
      const problem = check(row[col], now);
      if (problem) throw new PolicyError(400, "bad_value", problem);
    }
  }
}

/**
 * Atoms are ORed: any unconditional atom grants every row, otherwise owner,
 * team and public-filter atoms together limit the rows.
 */
async function resolveScope(atoms: Atom[], actor: Actor | null, db: DbPort, policy: TableRules): Promise<Scope> {
  const ownerCols: string[] = [];
  const teams: TeamAtom[] = [];
  let publicRows = false;
  for (const atom of atoms) {
    switch (atom.kind) {
      case "public":
        if (!policy.publicRows) return { kind: "all" };
        publicRows = true;
        break;
      case "authed":
        if (actor) return { kind: "all" };
        break;
      case "role":
        if (actor && (await hasRole(db, actor.id, atom))) return { kind: "all" };
        break;
      case "owner":
        if (actor) ownerCols.push(atom.col);
        break;
      case "teamMember":
        if (actor) teams.push(atom);
        break;
    }
  }
  if (ownerCols.length > 0 || teams.length > 0 || publicRows) return { kind: "rows", ownerCols, teams, publicRows };
  if (!actor) throw new PolicyError(401, "unauthorized", "Unauthorized");
  throw new PolicyError(403, "forbidden", "Not allowed");
}

function scopeConditions(call: Call, qualifier = ""): Fragment[] {
  const { scope, actor, policy } = call;
  if (scope.kind === "all") return [];
  const prefix = qualifier ? `${qualifier}.` : "";
  const parts: Fragment[] = [];
  if (actor) {
    for (const col of scope.ownerCols) parts.push({ sql: `${prefix}${quoteIdent(col)} = ?`, params: [actor.id] });
    for (const atom of scope.teams) parts.push(teamMemberCondition(atom, actor.id, prefix));
  }
  if (scope.publicRows && policy.publicRows) {
    const filter = whereClause(compileFilters(policy.publicRows, new Set(policy.read), false));
    parts.push({ sql: `(${filter.sql.replace(/^ WHERE /, "")})`, params: filter.params });
  }
  if (parts.length === 0) throw new PolicyError(403, "forbidden", "Not allowed");
  return [{ sql: `(${parts.map((p) => p.sql).join(" OR ")})`, params: parts.flatMap((p) => p.params) }];
}

function readableColumns(call: Call): string[] {
  return call.actor ? call.policy.read : (call.policy.publicRead ?? call.policy.read);
}

/** Columns the server sets or that identify the row; client values for them are dropped, never rejected. */
function serverColumns(call: Call): Set<string> {
  const cols = new Set([...call.policy.pk, ...Object.keys(call.policy.forced ?? {}), ...Object.keys(call.policy.stamped ?? {})]);
  if (call.scope.kind === "rows") for (const c of call.scope.ownerCols) cols.add(c);
  return cols;
}

function assertWritable(call: Call, col: string): void {
  if (!call.policy.write.includes(col)) {
    throw new PolicyError(403, "column_forbidden", `Column not writable: ${col}`);
  }
}

async function countRows(call: Call, where: Fragment): Promise<number> {
  const row = await call.db
    .prepare(`SELECT COUNT(*) AS cnt FROM ${quoteIdent(call.table)}${where.sql}`)
    .bind(...where.params)
    .first<{ cnt: number }>();
  return row?.cnt ?? 0;
}

function readWhere(call: Call): Fragment {
  const readable = new Set(readableColumns(call));
  return whereClause([...scopeConditions(call), ...compileFilters(call.req.filters, readable, false, call.policy.embedFilters)]);
}

// Cannot collide with a policy column: none starts with two underscores.
const MINE_OWNER = "__mine_owner";

/**
 * Select or RETURNING list. On a table with `mine` the owner column comes
 * back only under an alias that `outputRow` turns into `is_mine`, and an
 * `is_mine` item in the client's field list is skipped instead of refused.
 */
function outputColumns(call: Call, readable: readonly string[]): string {
  const mine = call.policy.mine;
  if (!mine) return compileFields(call.req.fields, readable);
  const { fields } = call.req;
  const kept = typeof fields === "string" ? fields.split(",").filter((item) => item.trim() !== "is_mine").join(",") : fields;
  return `${compileFields(kept, readable)}, ${quoteIdent(mine.col)} AS ${quoteIdent(MINE_OWNER)}`;
}

function outputRow(call: Call, row: Record<string, unknown>): Record<string, unknown> {
  const out = formatRow(row);
  if (!call.policy.mine) return out;
  out.is_mine = call.actor !== null && out[MINE_OWNER] === call.actor.id;
  delete out[MINE_OWNER];
  return out;
}

// Internal aliases carrying each card's lookup key; removed before the row leaves the server.
const AUTHOR_OWNER = "__author_owner";
const CATEGORY_REF = "__category_ref";
const LOOKUP_ID = "__lookup_id";
/** D1 binds at most 100 parameters per statement. */
const CARD_BATCH = 90;

/** Output key `key` gets `cols` of the `table` row whose id the select row holds in `col`. */
type Card = { key: string; alias: string; col: string; table: string; cols: readonly string[] };

/** Inner column list of a top-level `<table>(...)` or `<table>!hint(...)` item, or null. */
function embedColumns(call: Call, table: string): string[] | null {
  const { fields } = call.req;
  if (typeof fields !== "string") return null;
  const embed = new RegExp(`^${table}(?:![A-Za-z0-9_]+)?\\s*\\((.*)$`, "s");
  for (const item of splitTopLevel(fields)) {
    const match = embed.exec(item);
    if (match) return splitTopLevel(match[1].replace(/\)\s*$/, ""));
  }
  return null;
}

/** The author card ignores the embed's column list; the category card keeps its readable columns. */
function requestedCards(call: Call): Card[] {
  const { author, category } = call.policy;
  const cards: Card[] = [];
  if (author && embedColumns(call, "profiles")) {
    cards.push({ key: "profiles", alias: AUTHOR_OWNER, col: author.col, table: "profiles", cols: ["display_name", "avatar_url"] });
  }
  const asked = category ? embedColumns(call, category.table) : null;
  if (category && asked) {
    const readable = POLICY[category.table]?.read ?? [];
    const cols = asked.includes("*") ? readable : readable.filter((c) => asked.includes(c));
    cards.push({ key: category.table, alias: CATEGORY_REF, col: category.col, table: category.table, cols });
  }
  return cards;
}

/** The card for each id, read here so the ids stay on the server. */
async function cardsById(db: DbPort, card: Card, ids: string[]): Promise<Map<string, Record<string, unknown>>> {
  const found = new Map<string, Record<string, unknown>>();
  const cols = card.cols.map((c) => `, ${quoteIdent(c)}`).join("");
  for (let i = 0; i < ids.length; i += CARD_BATCH) {
    const batch = ids.slice(i, i + CARD_BATCH);
    const { results } = await db
      .prepare(`SELECT "id" AS ${quoteIdent(LOOKUP_ID)}${cols} FROM ${quoteIdent(card.table)} WHERE "id" IN (${batch.map(() => "?").join(", ")})`)
      .bind(...batch)
      .all<Record<string, unknown>>();
    for (const { [LOOKUP_ID]: id, ...rest } of results) found.set(String(id), formatRow(rest));
  }
  return found;
}

/** Output rows with each card set, or null when its row does not exist. */
async function withCards(call: Call, results: Record<string, unknown>[], cards: Card[]): Promise<Record<string, unknown>[]> {
  const keys = cards.map((card) =>
    results.map((row) => {
      const key = row[card.alias];
      delete row[card.alias];
      return typeof key === "string" ? key : null;
    }),
  );
  const found: Map<string, Record<string, unknown>>[] = [];
  for (const [n, card] of cards.entries()) {
    found.push(await cardsById(call.db, card, [...new Set(keys[n].filter((k): k is string => k !== null))]));
  }
  return results.map((row, i) => {
    const out = outputRow(call, row);
    for (const [n, card] of cards.entries()) {
      const key = keys[n][i];
      out[card.key] = (key !== null ? found[n].get(key) : undefined) ?? null;
    }
    return out;
  });
}

async function runSelect(call: Call): Promise<DbResult> {
  const readable = readableColumns(call);
  const cards = requestedCards(call);
  const columns = outputColumns(call, readable) + cards.map((c) => `, ${quoteIdent(c.col)} AS ${quoteIdent(c.alias)}`).join("");
  const where = readWhere(call);
  const order = compileOrder(call.req.orderBy, new Set(readable));
  const limit = compileLimit(call.req.range, call.req.limit, call.policy.maxLimit);
  const { results } = await call.db
    .prepare(`SELECT ${columns} FROM ${quoteIdent(call.table)}${where.sql}${order}${limit.sql}`)
    .bind(...where.params, ...limit.params)
    .all<Record<string, unknown>>();
  const body = cards.length > 0 ? await withCards(call, results, cards) : results.map((row) => outputRow(call, row));
  if (call.req.count !== "exact") return { status: 200, body };
  return { status: 200, body, count: await countRows(call, where) };
}

async function runCount(call: Call): Promise<DbResult> {
  return { status: 200, body: await countRows(call, readWhere(call)) };
}

/**
 * `RETURNING` list for a write the client chained with `.select()`, which the
 * shim marks with `returning: true`. `fields` alone cannot be the signal: the
 * shim has always sent `fields: '*'` on plain writes too. Checked before the
 * write runs, so an unreadable column is a 400 with nothing written.
 */
function returningColumns(call: Call): string | null {
  if ((call.req as DbRequest & { returning?: unknown }).returning !== true) return null;
  const readable = readableColumns(call);
  if (!call.policy.ops.select || readable.length === 0) throw new PolicyError(403, "forbidden", "Not allowed");
  return outputColumns(call, readable);
}

async function allRows(call: Call, sql: string, params: unknown[]): Promise<Record<string, unknown>[]> {
  const { results } = await call.db.prepare(sql).bind(...params).all<Record<string, unknown>>();
  return results.map((row) => outputRow(call, row));
}

/** Each row costs at least one query, so one request writes at most this many. */
const MAX_WRITE_ROWS = 100;

function assertRowCap(data: unknown): void {
  if (Array.isArray(data) && data.length > MAX_WRITE_ROWS) {
    throw new PolicyError(400, "too_many_rows", `At most ${MAX_WRITE_ROWS} rows per request`);
  }
}

function dataRows(data: unknown): Record<string, unknown>[] {
  assertRowCap(data);
  const list = Array.isArray(data) ? data : [data];
  if (list.length === 0) throw new PolicyError(400, "bad_data", "No rows to write");
  return list.map((row) => {
    if (!isRecord(row)) throw new PolicyError(400, "bad_data", "Each row must be an object");
    return row;
  });
}

/** Row as stored: client pk and writable columns, then forced and owner columns from the server. */
function insertRow(call: Call, row: Record<string, unknown>): { values: Record<string, unknown>; sent: string[] } {
  const actor = requireActor(call.actor);
  const defaults = call.policy.insertDefaults ?? {};
  const skip = new Set([...serverColumns(call), ...Object.keys(defaults)]);
  const values: Record<string, unknown> = {};
  const sent: string[] = [];
  for (const [col, val] of Object.entries(row)) {
    if (val === undefined) continue;
    const pkIndex = call.policy.pk.indexOf(col);
    if (pkIndex >= 0) {
      values[call.policy.pk[pkIndex]] = val;
      continue;
    }
    if (skip.has(col)) continue;
    assertWritable(call, col);
    values[col] = val;
    sent.push(col);
  }
  // Production ids have no column default in the snapshot; the client omits them on most inserts.
  if (call.policy.pk.length === 1 && call.policy.pk[0] === "id" && (values.id === undefined || values.id === null)) {
    values.id = crypto.randomUUID();
  }
  for (const [col, kind] of Object.entries(call.policy.forced ?? {})) {
    values[col] = kind === "uid" ? actor.id : call.now;
  }
  for (const col of Object.keys(call.policy.stamped ?? {})) values[col] = actor.id;
  for (const [col, value] of Object.entries(defaults)) values[col] = value;
  if (call.scope.kind === "rows") for (const col of call.scope.ownerCols) values[col] = actor.id;
  return { values, sent };
}

/**
 * An insert under a team-only scope must name a team where the caller holds
 * a required role; the check runs the scope condition against the new row.
 */
async function assertInsertAllowed(call: Call, values: Record<string, unknown>): Promise<void> {
  const { scope } = call;
  if (scope.kind === "all" || scope.ownerCols.length > 0) return;
  if (scope.teams.length === 0) throw new PolicyError(403, "forbidden", "Not allowed");
  const cols = [...new Set([...Object.keys(values), ...scope.teams.map((t) => t.teamCol)])];
  const source = cols.map((c) => `? AS ${quoteIdent(c)}`).join(", ");
  const [cond] = scopeConditions(call);
  const row = await call.db
    .prepare(`SELECT 1 AS ok FROM (SELECT ${source}) WHERE ${cond.sql}`)
    .bind(...cols.map((c) => toColumnValue(values[c] ?? null)), ...cond.params)
    .first();
  if (!row) throw new PolicyError(403, "row_forbidden", "Row not writable");
}

function insertSql(table: string, values: Record<string, unknown>): Fragment {
  const cols = Object.keys(values);
  return {
    sql: `INSERT INTO ${quoteIdent(table)} (${cols.map(quoteIdent).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    params: cols.map((c) => toColumnValue(values[c])),
  };
}

/**
 * Row a write without RETURNING answers with. On a table with `mine` the
 * stored row would carry the owner column, so only readable columns are kept;
 * the caller just wrote it under its own owner scope, hence `is_mine: true`.
 */
function echoRow(call: Call, values: Record<string, unknown>): Record<string, unknown> {
  if (!call.policy.mine) return values;
  const readable = readableColumns(call);
  return { ...Object.fromEntries(Object.entries(values).filter(([col]) => readable.includes(col))), is_mine: true };
}

async function runInsert(call: Call): Promise<DbResult> {
  const returning = returningColumns(call);
  const written: Record<string, unknown>[] = [];
  for (const row of dataRows(call.req.data)) {
    const { values } = insertRow(call, row);
    await assertInsertAllowed(call, values);
    const insert = insertSql(call.table, values);
    if (returning) {
      written.push(...(await allRows(call, `${insert.sql} RETURNING ${returning}`, insert.params)));
      continue;
    }
    await call.db.prepare(insert.sql).bind(...insert.params).run();
    written.push(echoRow(call, values));
  }
  return { status: 201, body: written };
}

/**
 * INSERT ... ON CONFLICT(pk) DO UPDATE of the writable columns the client
 * sent. The conflict update carries the owner scope, so a pk belonging to
 * another user changes nothing and is reported as 403.
 */
async function runUpsert(call: Call): Promise<DbResult> {
  const returning = returningColumns(call);
  const written: Record<string, unknown>[] = [];
  const table = quoteIdent(call.table);
  const guard = scopeConditions(call, table);
  for (const row of dataRows(call.req.data)) {
    const { values, sent } = insertRow(call, row);
    await assertInsertAllowed(call, values);
    const insert = insertSql(call.table, values);
    const refresh = [...(call.policy.forced?.updated_at === "now" ? ["updated_at"] : []), ...Object.keys(call.policy.stamped ?? {})];
    // With nothing to update, re-assigning the pk keeps the guard (and its 403) in force.
    const setCols = sent.length + refresh.length > 0 ? [...sent, ...refresh] : [call.policy.pk[0]];
    const set = setCols.map((c) => `${quoteIdent(c)} = excluded.${quoteIdent(c)}`).join(", ");
    const guardSql = guard.length > 0 ? ` WHERE ${guard.map((g) => g.sql).join(" AND ")}` : "";
    const sql = `${insert.sql} ON CONFLICT(${call.policy.pk.map(quoteIdent).join(", ")}) DO UPDATE SET ${set}${guardSql}`;
    if (returning) {
      // The guard skipping the update returns no row, which is the same 403 as `changes === 0`.
      const rows = await allRows(call, `${sql} RETURNING ${returning}`, [...insert.params, ...guard.flatMap((g) => g.params)]);
      if (rows.length === 0) throw new PolicyError(403, "row_forbidden", "Row not writable");
      written.push(...rows);
      continue;
    }
    const res = await call.db
      .prepare(sql)
      .bind(...insert.params, ...guard.flatMap((g) => g.params))
      .run();
    if (res.meta.changes === 0) throw new PolicyError(403, "row_forbidden", "Row not writable");
    written.push(echoRow(call, values));
  }
  return { status: 201, body: written };
}

function writeWhere(call: Call): Fragment {
  const filters = compileFilters(call.req.filters, new Set(call.policy.read), true);
  if (filters.length === 0) throw new PolicyError(400, "filter_required", "Refusing to write without a filter");
  return whereClause([...scopeConditions(call), ...filters]);
}

async function runUpdate(call: Call): Promise<DbResult> {
  const data = call.req.data;
  if (!isRecord(data)) throw new PolicyError(400, "bad_data", "Update data must be an object");
  const gated = call.policy.roleColumns;
  const guarded = gated ? Object.keys(data).filter((col) => data[col] !== undefined && gated.cols.includes(col)) : [];
  // Checked against the role itself, not the scope: owning the row must not unlock these columns.
  if (gated && guarded.length > 0 && !(await hasRole(call.db, requireActor(call.actor).id, gated.role))) {
    throw new PolicyError(403, "column_forbidden", `Column not writable: ${guarded[0]}`);
  }
  const returning = returningColumns(call);
  const where = writeWhere(call);
  const skip = serverColumns(call);
  // Moving a row to another team would escape the team check that matched it.
  const teamCols = new Set(call.scope.kind === "rows" ? call.scope.teams.map((t) => t.teamCol) : []);
  const sets: Fragment[] = [];
  for (const [col, val] of Object.entries(data)) {
    if (val === undefined || skip.has(col)) continue;
    if (teamCols.has(col)) throw new PolicyError(403, "column_forbidden", `Column not writable: ${col}`);
    assertWritable(call, col);
    sets.push({ sql: `${quoteIdent(col)} = ?`, params: [toColumnValue(val)] });
  }
  if (sets.length === 0) return { status: 200, body: returning ? [] : { success: true, count: 0 } };
  if (call.policy.forced?.updated_at === "now") sets.push({ sql: `${quoteIdent("updated_at")} = ?`, params: [call.now] });
  for (const col of Object.keys(call.policy.stamped ?? {})) {
    sets.push({ sql: `${quoteIdent(col)} = ?`, params: [requireActor(call.actor).id] });
  }
  const sql = `UPDATE ${quoteIdent(call.table)} SET ${sets.map((s) => s.sql).join(", ")}${where.sql}`;
  const params = [...sets.flatMap((s) => s.params), ...where.params];
  if (returning) return { status: 200, body: await allRows(call, `${sql} RETURNING ${returning}`, params) };
  const res = await call.db
    .prepare(sql)
    .bind(...params)
    .run();
  return { status: 200, body: { success: true, count: res.meta.changes } };
}

async function runDelete(call: Call): Promise<DbResult> {
  const returning = returningColumns(call);
  const where = writeWhere(call);
  if (returning) {
    return { status: 200, body: await allRows(call, `DELETE FROM ${quoteIdent(call.table)}${where.sql} RETURNING ${returning}`, where.params) };
  }
  const res = await call.db
    .prepare(`DELETE FROM ${quoteIdent(call.table)}${where.sql}`)
    .bind(...where.params)
    .run();
  return { status: 200, body: { success: true, count: res.meta.changes } };
}

async function runRpc(req: DbRequest, actor: Actor | null, db: DbPort): Promise<DbResult> {
  const fn = typeof req.fn === "string" ? req.fn : "";
  if (!Object.hasOwn(RPC, fn)) throw new PolicyError(403, "rpc_forbidden", "RPC not allowed");
  const args = isRecord(req.args) ? req.args : {};
  if (Object.hasOwn(PUBLIC_RPC, fn)) return { status: 200, body: await PUBLIC_RPC[fn](args, actor, db) };
  const caller = requireActor(actor);
  return { status: 200, body: await RPC[fn](args, caller, db) };
}

const RUNNERS: Record<DbOp, (call: Call) => Promise<DbResult>> = {
  select: runSelect,
  count: runCount,
  insert: runInsert,
  update: runUpdate,
  upsert: runUpsert,
  delete: runDelete,
};

/** Rows with no `id` or an `id` not stored yet: the ones an insert or upsert would create. */
async function newRowCount(db: DbPort, table: string, rows: Record<string, unknown>[]): Promise<number> {
  let fresh = 0;
  for (const row of rows) {
    if (row.id === undefined || row.id === null) {
      fresh++;
      continue;
    }
    const existing = await db.prepare(`SELECT 1 FROM ${quoteIdent(table)} WHERE "id" = ?`).bind(toColumnValue(row.id)).first();
    if (!existing) fresh++;
  }
  return fresh;
}

async function dispatch(req: DbRequest, actor: Actor | null, db: DbPort): Promise<DbResult> {
  const action = typeof req.action === "string" ? req.action : "";
  if (action === "rpc") return runRpc(req, actor, db);
  if (typeof req.table !== "string" || req.table === "") {
    throw new PolicyError(400, "missing_table", "Missing table");
  }
  if (!Object.hasOwn(POLICY, req.table)) throw new PolicyError(403, "table_forbidden", "Table not allowed");
  const table = req.table;
  const policy = POLICY[table];
  const atoms = isOp(action) ? policy.ops[action] : undefined;
  if (!isOp(action) || !atoms) throw new PolicyError(403, "action_forbidden", "Action not allowed");
  if (!actor && !policy.anon?.some((op) => op === action)) {
    throw new PolicyError(401, "unauthorized", "Unauthorized");
  }
  const now = new Date().toISOString();
  const scope = await resolveScope(atoms, actor, db, policy);
  if (actor && (action === "insert" || action === "upsert" || action === "update")) {
    // Before the guards below, which also run queries per row.
    assertRowCap(req.data);
    const rows = (Array.isArray(req.data) ? req.data : [req.data]).filter(isRecord);
    // An upsert that hits an existing row would rewrite these columns, so only a plain insert sets them.
    if (action !== "insert") {
      const fixed = policy.insertOnly?.find((col) => rows.some((row) => row[col] !== undefined));
      if (fixed) throw new PolicyError(403, "column_forbidden", `Column not writable: ${fixed}`);
    }
    if (policy.v3Columns) await guardV3Write(db, actor.id, rows, policy.v3Columns);
    if (policy.refGuards) await assertRefsAllowed(db, actor, rows, policy.refGuards);
    for (const [col, values] of Object.entries(policy.forbiddenValues ?? {})) {
      if (rows.some((row) => values.some((value) => row[col] === value))) {
        throw new PolicyError(403, "value_forbidden", `Not allowed: ${col}`);
      }
    }
    if (policy.valueChecks) assertValues(rows, policy.valueChecks, action === "update");
    if (policy.freeNoteLimit && action !== "update") await assertNoteLimit(db, actor.id, await newRowCount(db, table, rows), actor.creator ? actor.id : undefined);
  }
  return RUNNERS[action]({ table, policy, scope, actor, req, db, now });
}

function fail(status: number, code: string, error: string, details: Record<string, unknown> = {}): DbResult {
  return { status, body: { ...details, error, code } };
}

/** Maps any failure to `{ error, code }`; raw SQL messages never reach the client. */
function toErrorResult(error: unknown): DbResult {
  if (error instanceof DetailedPolicyError) return fail(error.status, error.code, error.message, error.details);
  if (error instanceof PolicyError) return fail(error.status, error.code, error.message);
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("UNIQUE constraint failed")) return fail(409, "conflict", "Record already exists");
  if (message.includes("NOT NULL constraint failed") || message.includes("CHECK constraint failed")) {
    return fail(400, "constraint", "A required column is missing or invalid");
  }
  console.log("[api/db] unexpected error:", message);
  return fail(500, "internal", "Internal error");
}

export async function handleDb(req: DbRequest, actor: Actor | null, db: DbPort): Promise<DbResult> {
  try {
    return await dispatch(req, actor, db);
  } catch (error: unknown) {
    return toErrorResult(error);
  }
}
