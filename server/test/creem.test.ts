// creem-checkout and creem-manage: only `fetch` (the Creem API) is stubbed; the real route,
// the real billing module and a real SQLite schema run.
import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { prodWithPendingSqlite } from "./d1Sqlite";
import { EMAIL, USER_ID, callFunction } from "./aiHarness";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const LIVE = "https://api.creem.io/v1";
const TEST = "https://test-api.creem.io/v1";
const KEYS = { CREEM_API_KEY: "creem-live-key", CREEM_API_KEY_TEST: "creem-test-key" };
const PRO_MONTHLY = "prod_1IL3uQWDELAPcDReuIESmR";
const TEAM_MONTHLY = "prod_55ktYniv6TFR0AVEW84P5t";
const TEST_PRO = "prod_1lYQmaM5ZPx9ffn3BcH6RN";
const DEFAULT_SUCCESS_URL = "https://satset.belajarcarabelajar.com/app/subscription/success";

interface CreemCall {
  method: string;
  url: string;
  apiKey: string | null;
  body: Record<string, unknown> | null;
}

type Route = { status?: number; json: unknown };

/** Routes by "METHOD url"; any other request fails the test. */
function stubCreem(routes: Record<string, Route>): CreemCall[] {
  const calls: CreemCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const text = await request.text();
    calls.push({
      method: request.method,
      url: request.url,
      apiKey: request.headers.get("x-api-key"),
      body: text ? JSON.parse(text) : null,
    });
    const route = routes[`${request.method} ${request.url}`];
    if (!route) throw new Error(`unexpected request ${request.method} ${request.url}`);
    return Response.json(route.json, { status: route.status ?? 200 });
  }) as unknown as typeof fetch;
  return calls;
}

interface SubFixture {
  id: string;
  user_id?: string;
  creem_subscription_id?: string | null;
  creem_customer_id?: string | null;
  creem_product_id?: string;
  plan_tier?: string;
  status?: string;
  mode?: string;
  created_at?: string;
}

function insertSub(sqlite: Database, f: SubFixture): void {
  sqlite
    .query(
      "INSERT INTO subscriptions (id, user_id, creem_customer_id, creem_subscription_id, creem_product_id, plan_tier, status, cancel_at_period_end, created_at, updated_at, mode, failed_payment_attempts) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0)",
    )
    .run(
      f.id,
      f.user_id ?? USER_ID,
      f.creem_customer_id === undefined ? "cust_1" : f.creem_customer_id,
      f.creem_subscription_id === undefined ? "sub_1" : f.creem_subscription_id,
      f.creem_product_id ?? PRO_MONTHLY,
      f.plan_tier ?? "pro",
      f.status ?? "active",
      f.created_at ?? "2026-10-01T00:00:00.000Z",
      f.created_at ?? "2026-10-01T00:00:00.000Z",
      f.mode ?? "live",
    );
}

interface SubRow {
  status: string;
  plan_tier: string;
  creem_product_id: string | null;
  cancel_at_period_end: number | null;
  canceled_at: string | null;
  current_period_end: string | null;
}

function sub(sqlite: Database, id: string): SubRow {
  return sqlite.query("SELECT * FROM subscriptions WHERE id = ?").get(id) as SubRow;
}

const checkout = (sqlite: Database, body: Record<string, unknown>, env: Record<string, unknown> = KEYS) =>
  callFunction("creem-checkout", sqlite, body, env);

const manage = (sqlite: Database, body: Record<string, unknown>, env: Record<string, unknown> = KEYS, userId = USER_ID) =>
  callFunction("creem-manage", sqlite, body, env, userId);

const CHECKOUT_REPLY: Route = {
  json: { id: "ch_1", mode: "prod", object: "checkout", status: "pending", checkout_url: "https://checkout.creem.io/ch_1" },
};

describe("creem-checkout", () => {
  it("answers checkout_url from a live Creem checkout with the user id in metadata and the user's email", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({ [`POST ${LIVE}/checkouts`]: CHECKOUT_REPLY });

    const res = await checkout(sqlite, { product_id: PRO_MONTHLY });

    expect(res.status).toBe(200);
    expect(((await res.json()) as { checkout_url: string }).checkout_url).toBe("https://checkout.creem.io/ch_1");
    expect(calls).toHaveLength(1);
    expect(calls[0].apiKey).toBe("creem-live-key");
    expect(calls[0].body?.product_id).toBe(PRO_MONTHLY);
    expect(calls[0].body?.metadata).toEqual({ userId: USER_ID });
    expect(calls[0].body?.customer).toEqual({ email: EMAIL });
    expect(calls[0].body?.success_url).toBe(DEFAULT_SUCCESS_URL);
  });

  it("forwards units and discount_code in Creem's snake case", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({ [`POST ${LIVE}/checkouts`]: CHECKOUT_REPLY });

    await checkout(sqlite, { product_id: TEAM_MONTHLY, units: 3, discount_code: "HEMAT" });

    expect(calls[0].body?.units).toBe(3);
    expect(calls[0].body?.discount_code).toBe("HEMAT");
  });

  it("uses the test base, test key and test products when CREEM_TEST_MODE is true", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({ [`POST ${TEST}/checkouts`]: CHECKOUT_REPLY });

    const res = await checkout(sqlite, { product_id: TEST_PRO }, { ...KEYS, CREEM_TEST_MODE: "true" });

    expect(res.status).toBe(200);
    expect(calls[0].apiKey).toBe("creem-test-key");
  });

  it("refuses an unknown product, and a product of the other mode, with 400 before calling Creem", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({});

    expect((await checkout(sqlite, { product_id: "prod_unknown" })).status).toBe(400);
    expect((await checkout(sqlite, { product_id: TEST_PRO })).status).toBe(400);
    expect((await checkout(sqlite, { product_id: PRO_MONTHLY }, { ...KEYS, CREEM_TEST_MODE: "true" })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("refuses with 409 when the user already has an active or trialing subscription in this mode", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({ [`POST ${LIVE}/checkouts`]: CHECKOUT_REPLY });
    insertSub(sqlite, { id: "s-active", status: "active", plan_tier: "team" });

    const res = await checkout(sqlite, { product_id: PRO_MONTHLY });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { current_plan: string }).current_plan).toBe("team");

    sqlite.query("UPDATE subscriptions SET status = 'trialing'").run();
    expect((await checkout(sqlite, { product_id: PRO_MONTHLY })).status).toBe(409);

    sqlite.query("UPDATE subscriptions SET status = 'canceled'").run();
    expect((await checkout(sqlite, { product_id: PRO_MONTHLY })).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it("keeps success_url on the allowlist and falls back to the default", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({ [`POST ${LIVE}/checkouts`]: CHECKOUT_REPLY });

    await checkout(sqlite, { product_id: PRO_MONTHLY, success_url: "https://satset-notetaking.pages.dev/app/billing" });
    await checkout(sqlite, { product_id: PRO_MONTHLY, success_url: "https://evil.example/app" });

    expect(calls[0].body?.success_url).toBe("https://satset-notetaking.pages.dev/app/billing");
    expect(calls[1].body?.success_url).toBe(DEFAULT_SUCCESS_URL);
  });

  it("answers 503 without calling Creem when the key is missing", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({});

    const res = await checkout(sqlite, { product_id: PRO_MONTHLY }, {});

    expect(res.status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it("maps a Creem error to 502 with its trace_id and without Creem's message", async () => {
    const sqlite = prodWithPendingSqlite();
    stubCreem({ [`POST ${LIVE}/checkouts`]: { status: 400, json: { message: "internal detail", trace_id: "tr_1" } } });

    const res = await checkout(sqlite, { product_id: PRO_MONTHLY });

    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text).trace_id).toBe("tr_1");
    expect(text).not.toContain("internal detail");
  });
});

describe("creem-manage", () => {
  it("schedules a cancel with onExecute and keeps the row active with cancel_at_period_end", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({ [`POST ${LIVE}/subscriptions/sub_1/cancel`]: { json: { id: "sub_1", status: "scheduled_cancel" } } });

    const res = await manage(sqlite, { action: "cancel", mode: "live", cancel_mode: "scheduled", on_execute: "cancel" });

    expect(res.status).toBe(200);
    expect(calls[0].apiKey).toBe("creem-live-key");
    expect(calls[0].body).toEqual({ mode: "scheduled", onExecute: "cancel" });
    expect(sub(sqlite, "s1").status).toBe("active");
    expect(sub(sqlite, "s1").cancel_at_period_end).toBe(1);
  });

  it("cancels immediately and marks the row canceled", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({ [`POST ${LIVE}/subscriptions/sub_1/cancel`]: { json: { id: "sub_1", status: "canceled" } } });

    const res = await manage(sqlite, { action: "cancel", mode: "live", cancel_mode: "immediate", on_execute: "cancel" });

    expect(res.status).toBe(200);
    expect(calls[0].body).toEqual({ mode: "immediate" });
    expect(sub(sqlite, "s1").status).toBe("canceled");
    expect(sub(sqlite, "s1").canceled_at).not.toBeNull();
  });

  it("pauses and resumes through Creem and mirrors the status", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({
      [`POST ${LIVE}/subscriptions/sub_1/pause`]: { json: { id: "sub_1", status: "paused" } },
      [`POST ${LIVE}/subscriptions/sub_1/resume`]: { json: { id: "sub_1", status: "active" } },
    });

    expect((await manage(sqlite, { action: "pause", mode: "live" })).status).toBe(200);
    expect(sub(sqlite, "s1").status).toBe("paused");
    expect((await manage(sqlite, { action: "resume", mode: "live" })).status).toBe(200);
    expect(sub(sqlite, "s1").status).toBe("active");
    expect(calls.map((c) => c.url)).toEqual([`${LIVE}/subscriptions/sub_1/pause`, `${LIVE}/subscriptions/sub_1/resume`]);
  });

  it("upgrades with product_id and update_behavior and mirrors the new product's tier", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({
      [`POST ${LIVE}/subscriptions/sub_1/upgrade`]: { json: { id: "sub_1", status: "active", product: { id: TEAM_MONTHLY } } },
    });

    const res = await manage(sqlite, { action: "upgrade", product_id: TEAM_MONTHLY, mode: "live", update_behavior: "proration-charge" });

    expect(res.status).toBe(200);
    expect(calls[0].body).toEqual({ product_id: TEAM_MONTHLY, update_behavior: "proration-charge" });
    expect(sub(sqlite, "s1").plan_tier).toBe("team");
    expect(sub(sqlite, "s1").creem_product_id).toBe(TEAM_MONTHLY);
  });

  it("updates items with update_behavior through POST /subscriptions/{id}", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({ [`POST ${LIVE}/subscriptions/sub_1`]: { json: { id: "sub_1", status: "active" } } });
    const items = [{ product_id: TEAM_MONTHLY, units: 5 }];

    const res = await manage(sqlite, { action: "update", items, mode: "live", update_behavior: "proration-charge" });

    expect(res.status).toBe(200);
    expect(calls[0].body).toEqual({ items, update_behavior: "proration-charge" });
  });

  it("answers the customer portal as { url } from customer_portal_link for the row's customer", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1", creem_customer_id: "cust_9" });
    const calls = stubCreem({ [`POST ${LIVE}/customers/billing`]: { json: { customer_portal_link: "https://creem.io/portal/x" } } });

    const res = await manage(sqlite, { action: "get_customer_portal", customer_id: "cust_9", mode: "live" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "https://creem.io/portal/x" });
    expect(calls[0].body).toEqual({ customer_id: "cust_9" });
  });

  it("refuses a portal for a customer id that is not the caller's with 403", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1", creem_customer_id: "cust_9" });
    const calls = stubCreem({});

    const res = await manage(sqlite, { action: "get_customer_portal", customer_id: "cust_other", mode: "live" });

    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("reads get_status from GET /subscriptions?subscription_id= and mirrors the status", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({
      [`GET ${LIVE}/subscriptions?subscription_id=sub_1`]: {
        json: { id: "sub_1", status: "past_due", current_period_end_date: "2026-12-01T00:00:00.000Z" },
      },
    });

    const res = await manage(sqlite, { action: "get_status", mode: "live" });

    expect(res.status).toBe(200);
    expect(((await res.json()) as { creem_data: { status: string } }).creem_data.status).toBe("past_due");
    expect(calls[0].method).toBe("GET");
    expect(sub(sqlite, "s1").status).toBe("past_due");
    expect(sub(sqlite, "s1").current_period_end).toBe("2026-12-01T00:00:00.000Z");
  });

  it("uses the test base and test key for a test-mode row", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s-test", mode: "test", creem_subscription_id: "sub_t" });
    const calls = stubCreem({ [`POST ${TEST}/subscriptions/sub_t/pause`]: { json: { id: "sub_t", status: "paused" } } });

    const res = await manage(sqlite, { action: "pause", mode: "test" });

    expect(res.status).toBe(200);
    expect(calls[0].apiKey).toBe("creem-test-key");
  });

  it("acts only on the caller's own latest subscription", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s-other", user_id: "someone-else", creem_subscription_id: "sub_other" });
    insertSub(sqlite, { id: "s-old", creem_subscription_id: "sub_old", created_at: "2026-01-01T00:00:00.000Z" });
    insertSub(sqlite, { id: "s-new", creem_subscription_id: "sub_new", created_at: "2026-09-01T00:00:00.000Z" });
    const calls = stubCreem({ [`POST ${LIVE}/subscriptions/sub_new/pause`]: { json: { id: "sub_new", status: "paused" } } });

    expect((await manage(sqlite, { action: "pause", mode: "live" })).status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(sub(sqlite, "s-other").status).toBe("active");
    expect(sub(sqlite, "s-old").status).toBe("active");

    expect((await manage(sqlite, { action: "pause", mode: "live" }, KEYS, "no-subscription-user")).status).toBe(404);
    expect(calls).toHaveLength(1);
  });

  it("reads get_products from the live product search", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubCreem({ [`GET ${LIVE}/products/search`]: { json: { items: [{ id: PRO_MONTHLY }] } } });

    const res = await manage(sqlite, { action: "get_products" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [{ id: PRO_MONTHLY }] });
    expect(calls[0].apiKey).toBe("creem-live-key");
  });

  it("answers 503 when the key for the row's mode is missing, and 400 for an unknown action", async () => {
    const sqlite = prodWithPendingSqlite();
    insertSub(sqlite, { id: "s1" });
    const calls = stubCreem({});

    expect((await manage(sqlite, { action: "pause", mode: "live" }, { CREEM_API_KEY_TEST: "creem-test-key" })).status).toBe(503);
    expect((await manage(sqlite, { action: "list_customers", mode: "live" })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
