/**
 * Utilities for safe database query construction.
 *
 * These helpers prevent two classes of injection:
 *  1. **LIKE pattern injection** — user input containing `%` or `_` is interpreted
 *     as a wildcard by PostgreSQL's LIKE/ILIKE operators.
 *  2. **PostgREST filter injection** — user input containing `,`, `(`, `)`, or `.`
 *     can break out of a filter value when embedded in `.or()` filter strings.
 */

/**
 * Escape LIKE/ILIKE special characters so user input is treated literally.
 *
 * PostgreSQL LIKE uses `\` as the default escape character:
 *  - `%` → `\%`  (literal percent)
 *  - `_` → `\_`  (literal underscore)
 *  - `\` → `\\`  (literal backslash)
 *
 * @example
 * ```ts
 * const safe = escapeLikePattern('100%_done');
 * query.ilike('title', `%${safe}%`);
 * // ILIKE '%100\%\_done%'  — matches the literal string "100%_done"
 * ```
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Build a safe ILIKE condition for use inside a PostgREST `.or()` filter string.
 *
 * The value is:
 *  1. LIKE-escaped (so `%` / `_` in input are literal),
 *  2. wrapped with `%…%` wildcards for a "contains" search,
 *  3. double-quoted with internal `\` and `"` escaped so that commas and other
 *     PostgREST syntax characters inside the value are not misinterpreted.
 *
 * @example
 * ```ts
 * const filter = [
 *   safeOrIlike('title', userInput),
 *   safeOrIlike('content', userInput),
 * ].join(',');
 * query.or(filter);
 * ```
 */
export function safeOrIlike(column: string, search: string): string {
  const likeEscaped = escapeLikePattern(search);
  const pattern = `%${likeEscaped}%`;
  // Inside PostgREST double-quoted values: escape \ and "
  const postgrestSafe = pattern.replace(/[\\"]/g, (ch) => `\\${ch}`);
  return `${column}.ilike."${postgrestSafe}"`;
}
