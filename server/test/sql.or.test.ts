import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import { freshDb } from "./d1Sqlite";

// The PostgREST `.or()` string as the client builds it: nested and()/or()
// groups (Community rank count) and double-quoted values (safeOrIlike).

const A = "user-a";
const B = "user-b";
let db: DbPort;

async function seedNote(id: string, userId: string, timestamp: number, title: string, content = "isi") {
  await db
    .prepare(
      "INSERT INTO notes (id, user_id, title, content, timestamp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
    )
    .bind(id, userId, title, content, timestamp)
    .run();
}

async function selectIds(or: string): Promise<{ status: number; ids: string[] }> {
  const res = await handleDb(
    { table: "notes", action: "select", fields: "id", filters: [{ op: "or", val: or }], orderBy: [{ column: "id", ascending: true }] },
    { id: A },
    db,
  );
  const ids = Array.isArray(res.body) ? (res.body as Array<{ id: string }>).map((r) => r.id) : [];
  return { status: res.status, ids };
}

beforeEach(async () => {
  db = freshDb();
  await seedNote("n6a", A, 6, "a");
  await seedNote("n5c", A, 5, "c");
  await seedNote("n5a", A, 5, "a");
  await seedNote("n4z", A, 4, "z", "kata, dengan (kurung)");
  await seedNote("b5c", B, 5, "c");
});

describe("or() filter", () => {
  test("a nested and() group, as in the Community rank count", async () => {
    expect(await selectIds("timestamp.gt.5,and(timestamp.eq.5,title.gt.b)")).toEqual({ status: 200, ids: ["n5c", "n6a"] });
  });

  test("an or() group nested inside and()", async () => {
    expect(await selectIds("and(timestamp.eq.5,or(title.eq.a,title.eq.c))")).toEqual({ status: 200, ids: ["n5a", "n5c"] });
  });

  test("a value with dots after the operator stays whole", async () => {
    expect(await selectIds("and(timestamp.eq.4,created_at.lte.2026-01-01T00:00:00.000Z)")).toEqual({ status: 200, ids: ["n4z"] });
  });

  test("a double-quoted value keeps its comma and parentheses", async () => {
    expect(await selectIds('title.eq.c,content.ilike."%kata, dengan (kurung)%"')).toEqual({ status: 200, ids: ["n4z", "n5c"] });
  });

  test('a quoted value unescapes \\" and \\\\', async () => {
    await seedNote("nq", A, 7, 'kutip "x" \\ y');
    expect(await selectIds('title.eq."kutip \\"x\\" \\\\ y"')).toEqual({ status: 200, ids: ["nq"] });
  });

  test("the owner scope still applies inside and()", async () => {
    const { ids } = await selectIds("and(timestamp.eq.5,title.eq.c)");
    expect(ids).toEqual(["n5c"]);
  });

  test("a forbidden column inside and() is 400", async () => {
    const res = await handleDb(
      { table: "profiles", action: "select", fields: "id", filters: [{ op: "or", val: "id.eq.x,and(id.eq.x,password_hash.eq.h)" }] },
      { id: A },
      db,
    );
    expect(res.status).toBe(400);
  });

  test("an unknown column inside and() is 400", async () => {
    expect((await selectIds("title.eq.a,and(nope.eq.1)")).status).toBe(400);
  });

  test("an unbalanced group is 400", async () => {
    expect((await selectIds("and(timestamp.eq.5")).status).toBe(400);
    expect((await selectIds("timestamp.eq.5)")).status).toBe(400);
  });

  test("an unterminated quote is 400", async () => {
    expect((await selectIds('title.eq."abc')).status).toBe(400);
  });

  test("SQL inside a value is bound, never run", async () => {
    expect(await selectIds("title.eq.x' OR '1'='1")).toEqual({ status: 200, ids: [] });
  });

  test("groups nested deeper than four levels are 400", async () => {
    expect((await selectIds("and(or(and(or(and(title.eq.a)))))")).status).toBe(400);
  });
});

// Same two steps as safeOrIlike in apps/web/src/lib/queryUtils.ts: LIKE escapes, then PostgREST quoting.
function clientIlike(column: string, search: string): string {
  const pattern = `%${search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
  return `${column}.ilike."${pattern.replace(/[\\"]/g, (ch) => `\\${ch}`)}"`;
}

describe("LIKE escapes", () => {
  beforeEach(async () => {
    await seedNote("promo", A, 8, "diskon 50%_off hari ini");
    await seedNote("decoy", A, 9, "diskon 50Xoff hari ini");
  });

  test("an escaped % and _ match literally, as in PostgreSQL", async () => {
    expect(await selectIds(clientIlike("title", "50%_off"))).toEqual({ status: 200, ids: ["promo"] });
  });

  test("an escaped _ does not match any character", async () => {
    expect(await selectIds(clientIlike("title", "50_off"))).toEqual({ status: 200, ids: [] });
  });

  test("an unescaped plain term still matches", async () => {
    expect(await selectIds(clientIlike("title", "DISKON 50X"))).toEqual({ status: 200, ids: ["decoy"] });
  });
});
