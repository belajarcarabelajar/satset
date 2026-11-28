import { describe, expect, test } from "bun:test";
import { onRequestGet } from "../../functions/api/health";
import { health } from "../health";
import { freshDb } from "./d1Sqlite";

type HealthCtx = Parameters<typeof onRequestGet>[0];

const SECRET_ERROR = "D1_ERROR: disk I/O error at /var/lib/d1/secret.sqlite";

function throwingDb(where: "prepare" | "first") {
  return {
    prepare(_sql: string) {
      if (where === "prepare") throw new Error(SECRET_ERROR);
      return {
        first: async () => {
          throw new Error(SECRET_ERROR);
        },
      };
    },
  };
}

describe("health on D1", () => {
  test("answers 200 {ok: true} when D1 answers the query", async () => {
    const res = await health(freshDb());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  test("is never cached and is JSON", async () => {
    const res = await health(freshDb());
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Content-Type")).toContain("application/json");
  });

  for (const where of ["prepare", "first"] as const) {
    test(`answers 503 {ok: false} without the error text when ${where} throws`, async () => {
      const res = await health(throwingDb(where));
      expect(res.status).toBe(503);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ ok: false });
      expect(text).not.toContain("D1_ERROR");
      expect(text).not.toContain("secret.sqlite");
    });
  }
});

describe("GET /api/health", () => {
  test("probes env.DB", async () => {
    const request = new Request("http://localhost/api/health");
    const ok = await onRequestGet({ request, env: { DB: freshDb() } } as unknown as HealthCtx);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });

    const down = await onRequestGet({ request, env: { DB: throwingDb("first") } } as unknown as HealthCtx);
    expect(down.status).toBe(503);
    expect(await down.json()).toEqual({ ok: false });
  });
});
