import type { DbPort } from "../db/port";
import { PolicyError } from "./types";

/** Note columns that must hold v3 ciphertext once their owner finished the E2EE migration. */
export const NOTE_V3_COLUMNS: readonly string[] = ["title", "content"];

const V3_PREFIX = "v3|";

/**
 * Server copy of `isV3` in apps/web/src/lib/e2ee/keys.ts, which server code
 * must not import: the `v3|` prefix and exactly four `|`-separated parts.
 */
export function isV3(value: unknown): boolean {
  return typeof value === "string" && value.startsWith(V3_PREFIX) && value.split("|").length === 4;
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/** A PolicyError whose response body carries `details` next to `error` and `code`. */
export class DetailedPolicyError extends PolicyError {
  constructor(
    status: number,
    code: string,
    message: string,
    readonly details: Record<string, unknown>,
  ) {
    super(status, code, message);
  }
}

/** 409 when a listed column holds a non-empty value that is not v3. */
export function assertV3(row: Record<string, unknown>, columns: readonly string[] = NOTE_V3_COLUMNS): void {
  for (const col of columns) {
    if (!isEmpty(row[col]) && !isV3(row[col])) {
      throw new PolicyError(409, "v3_required", `Column must hold v3 ciphertext: ${col}`);
    }
  }
}

export async function isMigrated(db: DbPort, userId: string): Promise<boolean> {
  try {
    const row = await db
      .prepare("SELECT 1 AS migrated FROM user_keys WHERE user_id = ? AND migrated_at IS NOT NULL")
      .bind(userId)
      .first();
    return row !== null;
  } catch (error: unknown) {
    // Production gets user_keys only when the owner applies 0003 by hand; until then nobody has migrated.
    if (error instanceof Error && error.message.includes("no such table: user_keys")) return false;
    throw error;
  }
}

/**
 * Write guard for notes: before the owner's migration every write is
 * unchanged; after it, any row with a non-v3 title or content is 409 and
 * nothing is written. The lookup runs only when some row is not v3.
 */
export async function guardV3Write(
  db: DbPort,
  userId: string,
  rows: Record<string, unknown>[],
  columns: readonly string[] = NOTE_V3_COLUMNS,
): Promise<void> {
  const allV3 = rows.every((row) => columns.every((col) => isEmpty(row[col]) || isV3(row[col])));
  if (allV3 || !(await isMigrated(db, userId))) return;
  for (const row of rows) assertV3(row, columns);
}

// SQL form of "non-empty and not isV3": substr is case-sensitive, and three `|` means four parts.
const notV3 = (col: string) =>
  `(${col} IS NOT NULL AND ${col} <> '' AND NOT (substr(${col}, 1, 3) = '${V3_PREFIX}' AND length(${col}) - length(replace(${col}, '|', '')) = 3))`;

/** `FROM ... WHERE` for one user's legacy notes (bind: user id). Notes marked unreadable stay as they are. */
export const LEGACY_NOTES_SQL = `FROM notes WHERE user_id = ? AND encryption_version IS NOT 'unreadable' AND (${notV3("title")} OR ${notV3("content")})`;

// Value still sealed with a pre-v3 key: `v1|` or `v2|` (case-sensitive) and exactly four parts.
const legacy = (col: string) =>
  `(substr(${col}, 1, 3) IN ('v1|', 'v2|') AND length(${col}) - length(replace(${col}, '|', '')) = 3)`;

/** `FROM ... WHERE` for one user's notes that only the email-derived legacy keyring opens (bind: user id). */
export const LEGACY_CIPHERTEXT_SQL = `FROM notes WHERE user_id = ? AND encryption_version IS NOT 'unreadable' AND (${legacy("title")} OR ${legacy("content")})`;
