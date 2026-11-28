import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { POLICY } from "../policy/tables";
import { pendingMigrationPaths } from "./d1Sqlite";

const PROD_SCHEMA = join(import.meta.dir, "prod-schema.sql");

const snapshotSql = (): string => readFileSync(PROD_SCHEMA, "utf8");

/** The snapshot plus the migrations production has not run yet (d1Sqlite PENDING_IN_PROD). */
const schemaSql = (): string => [snapshotSql(), ...pendingMigrationPaths().map((path) => readFileSync(path, "utf8"))].join("\n");

function tablesIn(sql: string): string[] {
  return [...sql.matchAll(/CREATE TABLE\s+(\w+)/g)].map((m) => m[1]).sort();
}

describe("policy table", () => {
  test("the snapshot has the 44 production tables", () => {
    expect(tablesIn(snapshotSql())).toHaveLength(44);
  });

  test("the snapshot plus the pending migrations has 44 tables", () => {
    expect(tablesIn(schemaSql())).toHaveLength(44);
  });

  test("POLICY keys equal the tables of the production snapshot plus the pending migrations", () => {
    expect(Object.keys(POLICY).sort()).toEqual(tablesIn(schemaSql()));
  });

  test("every policy column exists in its production table", () => {
    const sql = schemaSql();
    for (const [table, policy] of Object.entries(POLICY)) {
      const block = sql.split(`CREATE TABLE ${table} (`)[1]?.split(");")[0] ?? "";
      // A column added by ALTER TABLE in production is appended on the last line: ", a TEXT, b TEXT)".
      const columns = new Set([...block.matchAll(/(?:^|,)\s*(\w+)\s+(TEXT|INTEGER|REAL|BLOB)\b/gm)].map((m) => m[1]));
      // Pending migrations can add a column to a snapshot table with ALTER TABLE.
      const added = new RegExp(`ALTER TABLE ${table} ADD COLUMN (\\w+)\\s+(TEXT|INTEGER|REAL|BLOB)`, "g");
      for (const m of sql.matchAll(added)) columns.add(m[1]);
      const used = [...policy.pk, ...policy.read, ...policy.write, ...Object.keys(policy.forced ?? {})];
      for (const col of used) expect(`${table}.${col}:${columns.has(col)}`).toBe(`${table}.${col}:true`);
    }
  });
});
