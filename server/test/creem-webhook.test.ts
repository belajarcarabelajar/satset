// creem-webhook: Creem signs the raw body with HMAC-SHA256. The signature is computed here
// from test secrets; the real route, the real billing module and a real SQLite schema run.
import { describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";
import { d1FromSqlite, freshSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const JWT_SECRET = "test";
const LIVE_SECRET = "whsec_live_fixture";
const TEST_SECRET = "whsec_test_fixture";
const SECRETS = { CREEM_WEBHOOK_SECRET: LIVE_SECRET, CREEM_WEBHOOK_SECRET_TEST: TEST_SECRET };
const USER_ID = "user-billing-id";
const PRO_MONTHLY = "prod_1IL3uQWDELAPcDReuIESmR";
const TEAM_MONTHLY = "prod_55ktYniv6TFR0AVEW84P5t";

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sign(body: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
}

async function deliver(sqlite: Database, body: string, signature: string | null, env: Record<string, unknown> = SECRETS): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signature !== null) headers["creem-signature"] = signature;
  const request = new Request("https://satset.test/api/functions/creem-webhook", { method: "POST", headers, body });
  const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
  return await handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET, ...env } });
}

async function send(sqlite: Database, event: Record<string, unknown>, secret = LIVE_SECRET): Promise<Response> {
  const body = JSON.stringify(event);
  return await deliver(sqlite, body, await sign(body, secret));
}

function withUser(): Database {
  const sqlite = prodWithPendingSqlite();
  sqlite.query("INSERT INTO profiles (id, email, forum_role, role) VALUES (?, ?, 'member', 'user')").run(USER_ID, "billing@example.com");
  return sqlite;
}

function checkoutCompleted(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    eventType: "checkout.completed",
    object: {
      id: "ch_1",
      object: "checkout",
      mode: "prod",
      product: { id: TEAM_MONTHLY },
      customer: { id: "cust_1" },
      subscription: { id: "sub_1" },
      metadata: { userId: USER_ID },
      ...overrides,
    },
  };
}

function subscriptionEvent(id: string, eventType: string, object: Record<string, unknown> = {}): Record<string, unknown> {
  return { id, eventType, object: { id: "sub_1", object: "subscription", ...object } };
}

interface SubRow {
  id: string;
  user_id: string;
  status: string;
  plan_tier: string;
  mode: string;
  creem_customer_id: string | null;
  creem_product_id: string | null;
  cancel_at_period_end: number | null;
  current_period_start: string | null;
  current_period_end: string | null;
  failed_payment_attempts: number | null;
}

const subs = (sqlite: Database): SubRow[] => sqlite.query("SELECT * FROM subscriptions ORDER BY id").all() as SubRow[];
const bySubId = (sqlite: Database, creemId: string): SubRow =>
  sqlite.query("SELECT * FROM subscriptions WHERE creem_subscription_id = ?").get(creemId) as SubRow;
const logs = (sqlite: Database): { id: string; event_type: string; processed: number }[] =>
  sqlite.query("SELECT id, event_type, processed FROM subscription_webhook_logs ORDER BY created_at, id").all() as {
    id: string;
    event_type: string;
    processed: number;
  }[];

describe("creem-webhook", () => {
  it("inserts an active live subscription with the product's tier on checkout.completed and logs the event id", async () => {
    const sqlite = withUser();

    const res = await send(sqlite, checkoutCompleted("evt_1"));

    expect(res.status).toBe(200);
    const [row] = subs(sqlite);
    expect(row).toMatchObject({
      user_id: USER_ID,
      status: "active",
      plan_tier: "team",
      mode: "live",
      creem_customer_id: "cust_1",
      creem_product_id: TEAM_MONTHLY,
    });
    expect(logs(sqlite)).toEqual([{ id: "evt_1", event_type: "checkout.completed", processed: 1 }]);
  });

  it("accepts the test secret and records test mode when the object has no mode", async () => {
    const sqlite = withUser();

    const res = await send(sqlite, checkoutCompleted("evt_t", { mode: undefined }), TEST_SECRET);

    expect(res.status).toBe(200);
    expect(bySubId(sqlite, "sub_1").mode).toBe("test");
  });

  it("answers 401 and writes nothing for a missing, wrong or foreign signature", async () => {
    const sqlite = withUser();
    const body = JSON.stringify(checkoutCompleted("evt_bad"));

    expect((await deliver(sqlite, body, null)).status).toBe(401);
    expect((await deliver(sqlite, body, "00".repeat(32))).status).toBe(401);
    expect((await deliver(sqlite, body, await sign(body, "whsec_someone_else"))).status).toBe(401);
    expect((await deliver(sqlite, body, await sign(body, LIVE_SECRET), {})).status).toBe(401);
    expect(subs(sqlite)).toHaveLength(0);
    expect(logs(sqlite)).toHaveLength(0);
  });

  it("answers 200 to a repeated event id and changes nothing", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));
    sqlite.query("UPDATE subscriptions SET status = 'canceled'").run();

    const res = await send(sqlite, checkoutCompleted("evt_1"));

    expect(res.status).toBe(200);
    expect(bySubId(sqlite, "sub_1").status).toBe("canceled");
    expect(logs(sqlite)).toHaveLength(1);
  });

  it("deduplicates an event without an id by the SHA-256 hex of the raw body", async () => {
    const sqlite = withUser();
    const event = checkoutCompleted("ignored");
    delete event.id;
    const body = JSON.stringify(event);
    const signature = await sign(body, LIVE_SECRET);

    await deliver(sqlite, body, signature);
    await deliver(sqlite, body, signature);

    const digest = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
    expect(logs(sqlite).map((l) => l.id)).toEqual([digest]);
  });

  it("reads the old event_type and data fields", async () => {
    const sqlite = withUser();
    const { object } = checkoutCompleted("x") as { object: Record<string, unknown> };

    const res = await send(sqlite, { id: "evt_old", event_type: "checkout.completed", data: object });

    expect(res.status).toBe(200);
    expect(bySubId(sqlite, "sub_1").plan_tier).toBe("team");
  });

  it("upserts by creem_subscription_id, so a second checkout event for the same subscription adds no row", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));

    await send(sqlite, checkoutCompleted("evt_2", { product: { id: PRO_MONTHLY } }));

    expect(subs(sqlite)).toHaveLength(1);
    expect(bySubId(sqlite, "sub_1").plan_tier).toBe("pro");
  });

  it("upserts without the 0004 index, which a tables-only schema refresh does not carry", async () => {
    const sqlite = freshSqlite();
    sqlite.query("INSERT INTO profiles (id, email, forum_role, role) VALUES (?, ?, 'member', 'user')").run(USER_ID, "billing@example.com");

    expect((await send(sqlite, checkoutCompleted("evt_1"))).status).toBe(200);
    expect((await send(sqlite, checkoutCompleted("evt_2", { product: { id: PRO_MONTHLY } }))).status).toBe(200);

    expect(subs(sqlite)).toHaveLength(1);
    expect(bySubId(sqlite, "sub_1").plan_tier).toBe("pro");
  });

  it("keeps the row active and sets cancel_at_period_end on a scheduled cancel", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));

    await send(sqlite, subscriptionEvent("evt_2", "subscription.scheduled_cancel", { status: "scheduled_cancel" }));
    await send(sqlite, subscriptionEvent("evt_3", "subscription.update", { status: "scheduled_cancel" }));

    expect(bySubId(sqlite, "sub_1").status).toBe("active");
    expect(bySubId(sqlite, "sub_1").cancel_at_period_end).toBe(1);
  });

  it("sets active and the new period on subscription.paid, only for that subscription id", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));
    await send(sqlite, checkoutCompleted("evt_2", { subscription: { id: "sub_2" } }));
    sqlite.query("UPDATE subscriptions SET status = 'past_due'").run();

    await send(
      sqlite,
      subscriptionEvent("evt_3", "subscription.paid", {
        status: "active",
        current_period_start_date: "2026-11-01T00:00:00.000Z",
        current_period_end_date: "2026-12-01T00:00:00.000Z",
      }),
    );

    expect(bySubId(sqlite, "sub_1")).toMatchObject({
      status: "active",
      current_period_start: "2026-11-01T00:00:00.000Z",
      current_period_end: "2026-12-01T00:00:00.000Z",
    });
    expect(bySubId(sqlite, "sub_2").status).toBe("past_due");
  });

  it("marks the row canceled on subscription.canceled", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));

    await send(sqlite, subscriptionEvent("evt_2", "subscription.canceled", { status: "canceled", canceled_at: "2026-11-09T00:00:00.000Z" }));

    expect(bySubId(sqlite, "sub_1").status).toBe("canceled");
  });

  it("sets past_due on a failed payment, unpaid at the third, with a notification each time", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));
    const notifications = () =>
      sqlite.query("SELECT user_id, type, title, body FROM notifications ORDER BY created_at").all() as { user_id: string; body: string }[];

    await send(sqlite, subscriptionEvent("evt_f1", "subscription.payment_failed"));
    expect(bySubId(sqlite, "sub_1")).toMatchObject({ status: "past_due", failed_payment_attempts: 1 });
    expect(notifications()).toHaveLength(1);
    expect(notifications()[0].user_id).toBe(USER_ID);

    await send(sqlite, subscriptionEvent("evt_f2", "subscription.payment_failed"));
    await send(sqlite, subscriptionEvent("evt_f3", "subscription.payment_failed"));
    expect(bySubId(sqlite, "sub_1")).toMatchObject({ status: "unpaid", failed_payment_attempts: 3 });
    expect(notifications()).toHaveLength(3);
  });

  it("logs an unknown event type, answers 200 and changes no subscription", async () => {
    const sqlite = withUser();
    await send(sqlite, checkoutCompleted("evt_1"));

    const res = await send(sqlite, subscriptionEvent("evt_x", "subscription.something_new", { status: "canceled" }));

    expect(res.status).toBe(200);
    expect(bySubId(sqlite, "sub_1").status).toBe("active");
    expect(logs(sqlite).map((l) => l.id)).toContain("evt_x");
  });

  it("does not record a failed event as handled, so Creem's retry is applied", async () => {
    const sqlite = prodWithPendingSqlite();

    const failed = await send(sqlite, checkoutCompleted("evt_1"));
    expect(failed.status).toBe(500);
    expect(subs(sqlite)).toHaveLength(0);

    sqlite.query("INSERT INTO profiles (id, email, forum_role, role) VALUES (?, ?, 'member', 'user')").run(USER_ID, "billing@example.com");
    const retried = await send(sqlite, checkoutCompleted("evt_1"));

    expect(retried.status).toBe(200);
    expect(bySubId(sqlite, "sub_1").status).toBe("active");
    expect(logs(sqlite)).toEqual([{ id: "evt_1", event_type: "checkout.completed", processed: 1 }]);
  });

  // A request killed mid-way (Workers CPU limit) leaves its claim unprocessed.
  const claimAged = (sqlite: Database, ageMs: number): void => {
    sqlite
      .query(
        "INSERT INTO subscription_webhook_logs (id, event_type, creem_subscription_id, payload, processed, error_message, created_at) VALUES ('evt_1', 'checkout.completed', 'sub_1', '{}', 0, NULL, ?)",
      )
      .run(new Date(Date.now() - ageMs).toISOString());
  };

  it("reclaims an unprocessed claim older than 120 seconds and applies the retry", async () => {
    const sqlite = withUser();
    claimAged(sqlite, 10 * 60 * 1000);

    const res = await send(sqlite, checkoutCompleted("evt_1"));

    expect(res.status).toBe(200);
    expect(bySubId(sqlite, "sub_1").status).toBe("active");
    expect(logs(sqlite)).toEqual([{ id: "evt_1", event_type: "checkout.completed", processed: 1 }]);
  });

  it("answers the duplicate 200 for an unprocessed claim younger than 120 seconds", async () => {
    const sqlite = withUser();
    claimAged(sqlite, 30 * 1000);

    const res = await send(sqlite, checkoutCompleted("evt_1"));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, duplicate: true });
    expect(subs(sqlite)).toHaveLength(0);
  });

  it("cancels and downgrades to free only the refunded subscription on a full refund", async () => {
    const sqlite = withUser();
    sqlite.query("INSERT INTO profiles (id, email, forum_role, role) VALUES ('user-other-id', 'other@example.com', 'member', 'user')").run();
    await send(sqlite, checkoutCompleted("evt_1"));
    await send(sqlite, checkoutCompleted("evt_2", { subscription: { id: "sub_2" }, metadata: { userId: "user-other-id" } }));

    await send(sqlite, { id: "evt_r1", eventType: "refund.created", object: { id: "ref_1", object: "refund", full: true, subscription: { id: "sub_1" } } });
    await send(sqlite, { id: "evt_r2", eventType: "refund.created", object: { id: "ref_2", object: "refund", full: false, subscription: { id: "sub_2" } } });

    expect(bySubId(sqlite, "sub_1")).toMatchObject({ user_id: USER_ID, status: "canceled", plan_tier: "free" });
    expect(bySubId(sqlite, "sub_2")).toMatchObject({ user_id: "user-other-id", status: "active", plan_tier: "team" });
  });
});
