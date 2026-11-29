import { describe, expect, test } from "bun:test";
import calls from "./fixtures/client-calls.json";

// The D1 gateway compiles only plain column names (server/policy/sql.ts compileFields)
// and drops anything else, so a PostgREST alias such as `token:token_preview`
// reaches the client as a missing key (production crash on /app/integrations, 2026-11-29).
const ALIAS = /^[A-Za-z0-9_]+:[A-Za-z0-9_]+$/;

describe("client select fields", () => {
  test("no client select uses a column alias the gateway would drop", () => {
    const aliased = calls.calls
      .filter((c) => c.action === "select" || c.action === "count")
      .flatMap((c) => c.columns.filter((col) => ALIAS.test(col)).map((col) => `${c.file} ${c.table}: ${col}`));
    expect(aliased).toEqual([]);
  });
});
