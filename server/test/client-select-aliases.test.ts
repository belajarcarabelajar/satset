import { describe, expect, test } from "bun:test";
import calls from "./fixtures/client-calls.json";

// The D1 gateway compiles only plain column names (server/policy/sql.ts compileFields).
// A PostgREST alias such as `token:token_preview` was once dropped silently and reached
// the client as a missing key (production crash on /app/integrations, 2026-11-29); the
// gateway now answers it with 400 unknown_column, so a client alias fails loudly instead.
const ALIAS = /^[A-Za-z0-9_]+:[A-Za-z0-9_]+$/;

describe("client select fields", () => {
  test("no client select uses a column alias the gateway would drop", () => {
    const aliased = calls.calls
      .filter((c) => c.action === "select" || c.action === "count")
      .flatMap((c) => c.columns.filter((col) => ALIAS.test(col)).map((col) => `${c.file} ${c.table}: ${col}`));
    expect(aliased).toEqual([]);
  });
});
