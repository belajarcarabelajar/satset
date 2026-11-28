// Subset of the Cloudflare D1 API that server modules depend on. `env.DB`
// (D1Database) satisfies it as-is; tests use the bun:sqlite adapter in
// server/test/d1Sqlite.ts.

export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface DbPort {
  prepare(sql: string): DbStatement;
}
