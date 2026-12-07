// SQL fragments for the policy gateway. Every identifier passed in here has
// already been checked against a TablePolicy; request values only travel as
// bound parameters.
import { PolicyError, type EmbedFilter, type EmbedFilters } from "./types";

export interface Fragment {
  sql: string;
  params: unknown[];
}

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function badRequest(code: string, message: string): never {
  throw new PolicyError(400, code, message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Bind value for a filter: booleans become 0/1 and undefined becomes NULL, as SQLite stores them. */
function coerceScalar(val: unknown): unknown {
  if (val === undefined) return null;
  return typeof val === "boolean" ? (val ? 1 : 0) : val;
}

/** Bind value for a written column: objects and arrays are stored as JSON text. */
export function toColumnValue(val: unknown): unknown {
  if (typeof val === "boolean") return val ? 1 : 0;
  if (val !== null && typeof val === "object") return JSON.stringify(val);
  return val;
}

function placeholders(values: unknown[]): string {
  return values.map(() => "?").join(",");
}

function buildCondition(col: string, op: string, val: unknown): Fragment {
  const ident = quoteIdent(col);
  switch (op) {
    case "eq":
      if (Array.isArray(val)) {
        if (val.length === 0) return { sql: "1 = 0", params: [] };
        return { sql: `${ident} IN (${placeholders(val)})`, params: val.map(coerceScalar) };
      }
      return { sql: `${ident} = ?`, params: [coerceScalar(val)] };
    case "neq":
      return { sql: `${ident} != ?`, params: [coerceScalar(val)] };
    case "is":
      if (val === null || val === undefined || val === "null" || val === "NULL") return { sql: `${ident} IS NULL`, params: [] };
      if (val === true || val === "true" || val === "TRUE") return { sql: `${ident} IS 1`, params: [] };
      if (val === false || val === "false" || val === "FALSE") return { sql: `${ident} IS 0`, params: [] };
      return { sql: `${ident} = ?`, params: [coerceScalar(val)] };
    case "lt":
      return { sql: `${ident} < ?`, params: [coerceScalar(val)] };
    case "lte":
      return { sql: `${ident} <= ?`, params: [coerceScalar(val)] };
    case "gt":
      return { sql: `${ident} > ?`, params: [coerceScalar(val)] };
    case "gte":
      return { sql: `${ident} >= ?`, params: [coerceScalar(val)] };
    // Backslash escapes % and _ as in PostgreSQL, which the client's escapeLikePattern relies on.
    case "like":
      return { sql: `${ident} LIKE ? ESCAPE '\\'`, params: [coerceScalar(val)] };
    case "ilike":
      return { sql: `${ident} LIKE ? COLLATE NOCASE ESCAPE '\\'`, params: [coerceScalar(val)] };
    case "in":
      if (!Array.isArray(val) || val.length === 0) return { sql: "1 = 0", params: [] };
      return { sql: `${ident} IN (${placeholders(val)})`, params: val.map(coerceScalar) };
    case "not": {
      const inner = isRecord(val) ? val : {};
      const innerOp = typeof inner.op === "string" ? inner.op : "eq";
      if (innerOp === "not" || innerOp === "or") badRequest("bad_operator", `Unsupported operator in not(): ${innerOp}`);
      const built = buildCondition(col, innerOp, inner.val);
      return { sql: `NOT (${built.sql})`, params: built.params };
    }
    default:
      return badRequest("bad_operator", `Unsupported filter operator: ${op}`);
  }
}

/** True for PostgREST embedded-resource columns such as `blog_post_tags.tag_id`, which the D1 shim never joined. */
function isEmbeddedColumn(col: string): boolean {
  return col.includes(".");
}

function checkColumn(col: string, readable: ReadonlySet<string>): void {
  if (!readable.has(col)) badRequest("unknown_column", `Unknown column: ${col}`);
}

const MAX_GROUP_DEPTH = 4;

/** Split a PostgREST logic list on top-level commas; parentheses and double-quoted values never split. */
function splitLogic(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = "";
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (quoted) {
      current += ch;
      if (ch === "\\" && i + 1 < list.length) current += list[++i];
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    if (ch === '"') quoted = true;
    if (ch === "(") depth++;
    if (ch === ")" && --depth < 0) badRequest("bad_filter", "Unbalanced parentheses in or()");
    current += ch;
  }
  if (quoted) badRequest("bad_filter", "Unterminated quote in or()");
  if (depth !== 0) badRequest("bad_filter", "Unbalanced parentheses in or()");
  parts.push(current.trim());
  return parts.filter(Boolean);
}

/** `"..."` as safeOrIlike writes it: outer quotes dropped, `\"` and `\\` unescaped. */
function unquote(val: string): string {
  if (!val.startsWith('"')) return val;
  if (val.length < 2 || !val.endsWith('"')) badRequest("bad_filter", "Malformed quoted value in or()");
  return val.slice(1, -1).replace(/\\(.)/gs, "$1");
}

/** One `col.op.val` term. A term without two dots is skipped, as before. */
function parseTerm(part: string, readable: ReadonlySet<string>): Fragment | null {
  const firstDot = part.indexOf(".");
  if (firstDot < 0) return null;
  const col = part.slice(0, firstDot);
  const rest = part.slice(firstDot + 1);
  const secondDot = rest.indexOf(".");
  if (secondDot < 0) return null;
  checkColumn(col, readable);
  return buildCondition(col, rest.slice(0, secondDot), unquote(rest.slice(secondDot + 1)));
}

/**
 * PostgREST logic list such as `a.gt.1,and(a.eq.1,b.gt.2)`: terms joined by
 * `joiner`, with nested `and(...)`, `or(...)` or bare `(...)` groups. Every
 * column is checked against `readable`; values only travel as parameters.
 */
function parseLogic(list: string, joiner: "AND" | "OR", readable: ReadonlySet<string>, depth: number): Fragment | null {
  if (depth > MAX_GROUP_DEPTH) badRequest("bad_filter", "or() groups nest too deep");
  const fragments: string[] = [];
  const params: unknown[] = [];
  for (const part of splitLogic(list)) {
    const group = /^(and|or)?\((.*)\)$/s.exec(part);
    const built = group
      ? parseLogic(group[2], group[1] === "and" ? "AND" : group[1] === "or" ? "OR" : joiner, readable, depth + 1)
      : parseTerm(part, readable);
    if (!built) continue;
    fragments.push(built.sql);
    params.push(...built.params);
  }
  if (fragments.length === 0) return null;
  return { sql: `(${fragments.join(` ${joiner} `)})`, params };
}

function parseOrFilter(filter: string, readable: ReadonlySet<string>): Fragment | null {
  return parseLogic(filter, "OR", readable, 0);
}

/** `pk IN (SELECT fk FROM link WHERE col ...)`; identifiers come from the policy entry, the value is bound. */
function embedCondition(embed: EmbedFilter, op: string, val: unknown): Fragment {
  if (op !== "eq" && op !== "in") badRequest("bad_operator", `Unsupported filter operator on ${embed.table}.${embed.col}: ${op}`);
  const inner = buildCondition(embed.col, op, val);
  return {
    sql: `${quoteIdent(embed.pk)} IN (SELECT ${quoteIdent(embed.fk)} FROM ${quoteIdent(embed.table)} WHERE ${inner.sql})`,
    params: inner.params,
  };
}

/**
 * Client filters to SQL conditions. `forWrite` turns embedded-resource
 * filters into a 400: ignoring one on update or delete would widen the
 * write. On reads an embedded column listed in `embeds` becomes a subquery
 * condition; any other is ignored as the old handler did.
 */
export function compileFilters(filters: unknown, readable: ReadonlySet<string>, forWrite: boolean, embeds: EmbedFilters = {}): Fragment[] {
  const out: Fragment[] = [];
  if (filters === null || filters === undefined) return out;
  if (Array.isArray(filters)) {
    for (const f of filters) {
      if (!isRecord(f)) badRequest("bad_filter", "Malformed filter");
      const op = typeof f.op === "string" ? f.op : "eq";
      if (op === "or") {
        if (typeof f.val !== "string") badRequest("bad_filter", "or() needs a filter string");
        const group = parseOrFilter(f.val, readable);
        if (group) out.push(group);
        continue;
      }
      const col = typeof f.col === "string" ? f.col : "";
      if (isEmbeddedColumn(col)) {
        if (forWrite) badRequest("unknown_column", `Unknown column: ${col}`);
        if (Object.hasOwn(embeds, col)) out.push(embedCondition(embeds[col], op, f.val));
        continue;
      }
      checkColumn(col, readable);
      out.push(buildCondition(col, op, f.val));
    }
    return out;
  }
  if (isRecord(filters)) {
    // Legacy `{ col: value }` shape, still accepted for hand-written callers.
    for (const [col, val] of Object.entries(filters)) {
      checkColumn(col, readable);
      out.push(buildCondition(col, "eq", val));
    }
    return out;
  }
  return badRequest("bad_filter", "Malformed filters");
}

export function whereClause(conditions: Fragment[]): Fragment {
  if (conditions.length === 0) return { sql: "", params: [] };
  return {
    sql: ` WHERE ${conditions.map((c) => c.sql).join(" AND ")}`,
    params: conditions.flatMap((c) => c.params),
  };
}

export function compileOrder(orderBy: unknown, readable: ReadonlySet<string>): string {
  if (orderBy === null || orderBy === undefined) return "";
  const items = Array.isArray(orderBy) ? orderBy : [orderBy];
  const clauses: string[] = [];
  for (const item of items) {
    if (!isRecord(item) || typeof item.column !== "string") badRequest("bad_order", "Malformed orderBy");
    if (isEmbeddedColumn(item.column)) continue;
    checkColumn(item.column, readable);
    clauses.push(`${quoteIdent(item.column)} ${item.ascending ? "ASC" : "DESC"}`);
  }
  return clauses.length > 0 ? ` ORDER BY ${clauses.join(", ")}` : "";
}

/** Split a PostgREST select list on top-level commas only, so `rel(a, b)` stays one item. */
export function splitTopLevel(list: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      items.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  items.push(current);
  return items.map((s) => s.trim()).filter(Boolean);
}

/**
 * Select list from the request. `*` expands to the readable columns, never
 * to a bare `SELECT *`. Embedded resources (any item with `(`, such as
 * `rel(*)`, `rel!fk(...)`, `alias:rel(...)`) are dropped because the shim
 * never joined them. Any other item that is not a readable plain column is a
 * 400 `unknown_column`, including PostgREST aliases (`token:token_preview`),
 * dotted paths and casts, since dropping them hands the client a missing key.
 */
export function compileFields(fields: unknown, readable: readonly string[]): string {
  const readableSet = new Set(readable);
  const chosen: string[] = [];
  const raw = typeof fields === "string" && fields.trim() !== "" ? fields : "*";
  for (const item of splitTopLevel(raw)) {
    if (item === "*") {
      chosen.push(...readable);
      continue;
    }
    if (item.includes("(")) continue;
    checkColumn(item, readableSet);
    chosen.push(item);
  }
  const unique = [...new Set(chosen.length > 0 ? chosen : readable)];
  return unique.map(quoteIdent).join(", ");
}

function toCount(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    badRequest("bad_range", `Invalid ${name}`);
  }
  return value;
}

/**
 * LIMIT/OFFSET from `range` or `limit`, clamped to `maxLimit`. A request with
 * neither stays unbounded, as before, so note export and sync scans keep
 * every row the caller owns.
 */
export function compileLimit(range: unknown, limit: unknown, maxLimit: number): Fragment {
  if (range !== null && range !== undefined) {
    if (!isRecord(range)) badRequest("bad_range", "Invalid range");
    const from = toCount(range.from, "range.from");
    const to = toCount(range.to, "range.to");
    if (to < from) badRequest("bad_range", "Invalid range");
    return { sql: " LIMIT ? OFFSET ?", params: [Math.min(to - from + 1, maxLimit), from] };
  }
  if (limit === null || limit === undefined || limit === 0) return { sql: "", params: [] };
  const n = toCount(limit, "limit");
  return { sql: " LIMIT ?", params: [Math.min(n, maxLimit)] };
}

const BOOLEAN_COLUMNS = new Set([
  "pinned",
  "archived",
  "encrypted",
  "revoked",
  "paired",
  "processed",
  "onboarding_completed",
  "tour_completed",
  "is_restricted",
  "is_pinned",
  "is_locked",
  "is_banned",
  "is_read",
  "is_active",
  "is_enabled",
  "cancel_at_period_end",
  "skipped",
  "photo_ocr_consent",
]);

/** Same post-processing the old handler applied: 0/1 flags to booleans and `labels` JSON to an array. */
export function formatRow(row: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...row };
  for (const [key, val] of Object.entries(copy)) {
    if (BOOLEAN_COLUMNS.has(key)) copy[key] = val === 1;
    if (key === "labels" && typeof val === "string") {
      try {
        copy.labels = JSON.parse(val);
      } catch {
        copy.labels = [];
      }
    }
  }
  return copy;
}
