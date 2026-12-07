import { Database, type SQLQueryBindings } from "bun:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { DbPort, DbStatement } from "../db/port";

const PROD_SCHEMA = join(import.meta.dir, "prod-schema.sql");
const MIGRATIONS_DIR = join(import.meta.dir, "..", "..", "migrations");

function toBindings(values: unknown[]): SQLQueryBindings[] {
  return values.map((value, index) => {
    // D1 rejects undefined instead of binding NULL; mirror that so tests catch it.
    if (value === undefined) {
      throw new TypeError(`D1_TYPE_ERROR: undefined bound at position ${index + 1}`);
    }
    return value as SQLQueryBindings;
  });
}

export function d1FromSqlite(db: Database): DbPort {
  const statement = (sql: string, values: unknown[]): DbStatement => ({
    bind: (...next: unknown[]) => statement(sql, next),
    all: async <T = Record<string, unknown>>() => ({
      results: db.query(sql).all(...toBindings(values)) as T[],
    }),
    first: async <T = Record<string, unknown>>() =>
      (db.query(sql).get(...toBindings(values)) as T | null | undefined) ?? null,
    run: async () => {
      const result = db.query(sql).run(...toBindings(values));
      return { meta: { changes: result.changes } };
    },
  });
  return { prepare: (sql: string) => statement(sql, []) };
}

export function execSqlFile(db: Database, path: string): void {
  db.run(readFileSync(path, "utf8"));
}

/** In-memory database loaded with the production schema snapshot. */
export function freshSqlite(): Database {
  const db = new Database(":memory:");
  execSqlFile(db, PROD_SCHEMA);
  return db;
}

export function freshDb(): DbPort {
  return d1FromSqlite(freshSqlite());
}

/**
 * Migrations production has not run yet; the owner applies each one by hand
 * (migrations/README.md). Remove a name once production has it and
 * prod-schema.sql is refreshed.
 */
export const PENDING_IN_PROD: string[] = ["0009_auth_rate.sql", "0010_profiles_email_unique.sql"];

export const pendingMigrationPaths = (): string[] => PENDING_IN_PROD.map((name) => join(MIGRATIONS_DIR, name));

/** The production snapshot plus the pending migrations: production once the owner applies them. */
export function prodWithPendingSqlite(): Database {
  const db = freshSqlite();
  for (const path of pendingMigrationPaths()) execSqlFile(db, path);
  return db;
}

export function prodWithPendingDb(): DbPort {
  return d1FromSqlite(prodWithPendingSqlite());
}

/**
 * In-memory database built by applying the migrations/*.sql files in name order, every file or
 * only those whose name sorts before `before`. Unlike the tables-only snapshot it carries the
 * migrations' indexes and triggers, as production does.
 */
export function migratedSqlite(before?: string): Database {
  const db = new Database(":memory:");
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql") && (before === undefined || name < before))
    .sort();
  for (const name of files) {
    execSqlFile(db, join(MIGRATIONS_DIR, name));
  }
  return db;
}

/** In-memory database built by applying every migrations/*.sql file in name order. */
export function migratedDb(): DbPort {
  return d1FromSqlite(migratedSqlite());
}
