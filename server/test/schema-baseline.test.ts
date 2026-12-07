import { describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { freshDb, migratedDb, prodWithPendingDb } from "./d1Sqlite";

type ColumnMap = Map<string, Set<string>>;

async function columnMap(db: DbPort): Promise<ColumnMap> {
  // sqlite_% and _cf_% are engine internals; d1_migrations is written by wrangler, not by the SQL files.
  const { results: tables } = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name <> 'd1_migrations' ORDER BY name",
    )
    .all<{ name: string }>();
  const map: ColumnMap = new Map();
  for (const { name } of tables) {
    const { results: columns } = await db
      .prepare("SELECT name FROM pragma_table_info(?)")
      .bind(name)
      .all<{ name: string }>();
    map.set(name, new Set(columns.map((column) => column.name)));
  }
  return map;
}

function describeDrift(prod: ColumnMap, repo: ColumnMap) {
  const prodOnlyTables = [...prod.keys()].filter((table) => !repo.has(table));
  const repoOnlyTables = [...repo.keys()].filter((table) => !prod.has(table));
  const columnDiffs = [...prod.keys()]
    .filter((table) => repo.has(table))
    .map((table) => {
      const prodColumns = prod.get(table) ?? new Set<string>();
      const repoColumns = repo.get(table) ?? new Set<string>();
      return {
        table,
        prodOnly: [...prodColumns].filter((column) => !repoColumns.has(column)).sort(),
        repoOnly: [...repoColumns].filter((column) => !prodColumns.has(column)).sort(),
      };
    })
    .filter((diff) => diff.prodOnly.length > 0 || diff.repoOnly.length > 0);
  return { prodOnlyTables, repoOnlyTables, columnDiffs };
}

describe("production schema baseline", () => {
  test("prod snapshot loads all 45 tables", async () => {
    const prod = await columnMap(freshDb());
    expect(prod.size).toBe(45);
    expect(prod.get("teams")?.has("id")).toBe(true);
  });

  test("prod snapshot plus the pending migrations has 45 tables", async () => {
    const prod = await columnMap(prodWithPendingDb());
    expect(prod.size).toBe(45);
    expect(prod.has("agent_inbox")).toBe(true);
    expect(prod.has("api_key_rate")).toBe(true);
  });

  test("migrations match prod schema plus the pending migrations", async () => {
    const prod = await columnMap(prodWithPendingDb());
    const repo = await columnMap(migratedDb());
    expect(describeDrift(prod, repo)).toEqual({
      prodOnlyTables: [],
      repoOnlyTables: [],
      columnDiffs: [],
    });
  });
});
