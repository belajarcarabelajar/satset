// Creem billing: checkout and subscription management, plus the row helpers the signed webhook
// (creemWebhook.ts) shares. Creem is called with fetch (no SDK). Product ids and tiers come from
// the Supabase functions this replaces (creem-checkout and creem-webhook, removed in 2c2cb78).
import type { DbPort } from "../db/port";

export type CreemMode = "live" | "test";

export interface CreemEnv {
  CREEM_API_KEY?: string;
  CREEM_API_KEY_TEST?: string;
  CREEM_WEBHOOK_SECRET?: string;
  CREEM_WEBHOOK_SECRET_TEST?: string;
  /** "true" only in the Pages preview environment. */
  CREEM_TEST_MODE?: string;
}

export interface BillingResult {
  status: number;
  body: unknown;
}

const API_BASE: Record<CreemMode, string> = {
  live: "https://api.creem.io/v1",
  test: "https://test-api.creem.io/v1",
};

/** Products a checkout or upgrade may use, per mode. */
export const CHECKOUT_PRODUCTS: Record<CreemMode, ReadonlySet<string>> = {
  live: new Set([
    "prod_1IL3uQWDELAPcDReuIESmR", // Pro Monthly
    "prod_2U11ADrUYqvhkIDHnL89US", // Pro Yearly
    "prod_55ktYniv6TFR0AVEW84P5t", // Team Monthly
    "prod_1zVUGTtZR4PF1l7KHMQznT", // Team Yearly
  ]),
  test: new Set([
    "prod_1lYQmaM5ZPx9ffn3BcH6RN", // Test: Pro (active)
    "prod_4ZNFxI0sscnjGMYuGUz5JZ", // Test: Pro (archived)
  ]),
};

export const PRODUCT_TIER_MAP: Readonly<Record<string, string>> = {
  prod_1IL3uQWDELAPcDReuIESmR: "pro",
  prod_2U11ADrUYqvhkIDHnL89US: "pro",
  prod_55ktYniv6TFR0AVEW84P5t: "team",
  prod_1zVUGTtZR4PF1l7KHMQznT: "team",
  prod_1lYQmaM5ZPx9ffn3BcH6RN: "pro",
  prod_4ZNFxI0sscnjGMYuGUz5JZ: "pro",
  // Placeholder ids kept from the old webhook for simulated rows.
  prod_pro_monthly: "pro",
  prod_team_monthly: "team",
  prod_pro_yearly: "pro",
  prod_team_yearly: "team",
  prod_test_pro_monthly: "pro",
  prod_test_team_monthly: "team",
};

/** An unknown product maps to "pro", as the old webhook did. */
export function tierForProduct(productId: string): string {
  return PRODUCT_TIER_MAP[productId] ?? "pro";
}

export const DEFAULT_SUCCESS_URL = "https://satset.belajarcarabelajar.com/app/subscription/success";

const ALLOWED_SUCCESS_URLS = [
  "https://satset.belajarcarabelajar.com/",
  "https://satset-notetaking.pages.dev/",
  "http://localhost:5173/",
  "http://localhost:8080/",
  "http://localhost:3000/",
];

function successUrl(value: unknown): string {
  if (typeof value !== "string" || value === "") return DEFAULT_SUCCESS_URL;
  return ALLOWED_SUCCESS_URLS.some((allowed) => value.startsWith(allowed)) ? value : DEFAULT_SUCCESS_URL;
}

export type Json = Record<string, unknown>;

export const isRecord = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
export const str = (value: unknown): string => (typeof value === "string" ? value : "");

const checkoutMode = (env: CreemEnv): CreemMode => (env.CREEM_TEST_MODE === "true" ? "test" : "live");
const apiKey = (env: CreemEnv, mode: CreemMode): string | undefined =>
  mode === "test" ? env.CREEM_API_KEY_TEST : env.CREEM_API_KEY;

const unconfigured = (): BillingResult => ({
  status: 503,
  body: { error: "Payment service not configured", code: "billing_unconfigured" },
});

class CreemRequestError extends Error {
  constructor(
    readonly status: number,
    readonly traceId?: string,
  ) {
    super("Creem request failed");
    this.name = "CreemRequestError";
  }
}

async function creemRequest(mode: CreemMode, key: string, method: "GET" | "POST", path: string, body?: Json): Promise<Json> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE[mode]}${path}`, {
      method,
      headers: body ? { "x-api-key": key, "Content-Type": "application/json" } : { "x-api-key": key },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CreemRequestError(0);
  }
  let json: unknown;
  try {
    json = JSON.parse(await res.text());
  } catch {
    json = null;
  }
  if (!res.ok) {
    const traceId = isRecord(json) ? str(json.trace_id) || str(json.traceId) : "";
    throw new CreemRequestError(res.status, traceId || undefined);
  }
  if (!isRecord(json)) throw new CreemRequestError(res.status);
  return json;
}

// Creem error bodies can quote request data, so only the status and trace id are logged or returned.
function creemFailure(fnName: string, error: unknown): BillingResult {
  if (!(error instanceof CreemRequestError)) throw error;
  console.log(`[api/functions] ${fnName} Creem request failed:`, error.status, error.traceId ?? "");
  return {
    status: 502,
    body: { error: "Payment service error", code: "creem_failed", status: error.status, ...(error.traceId ? { trace_id: error.traceId } : {}) },
  };
}

export async function createCheckout(
  db: DbPort,
  env: CreemEnv,
  user: { id: string; email?: string },
  body: Json,
): Promise<BillingResult> {
  const mode = checkoutMode(env);
  const productId = body.product_id;
  if (typeof productId !== "string" || !CHECKOUT_PRODUCTS[mode].has(productId)) {
    return { status: 400, body: { error: "Invalid product_id" } };
  }

  const existing = await db
    .prepare("SELECT plan_tier FROM subscriptions WHERE user_id = ? AND mode = ? AND status IN ('active', 'trialing') LIMIT 1")
    .bind(user.id, mode)
    .first<{ plan_tier: string }>();
  if (existing) {
    return {
      status: 409,
      body: {
        error: "Already subscribed",
        current_plan: existing.plan_tier,
        mode,
        message: `Anda sudah memiliki subscription aktif (${mode} mode). Kelola di halaman Pricing.`,
      },
    };
  }

  const key = apiKey(env, mode);
  if (!key) return unconfigured();

  const email =
    user.email ??
    (await db.prepare("SELECT email FROM profiles WHERE id = ?").bind(user.id).first<{ email: string | null }>())?.email ??
    undefined;
  const units = typeof body.units === "number" && Number.isInteger(body.units) && body.units > 0 ? body.units : undefined;

  const payload: Json = {
    product_id: productId,
    success_url: successUrl(body.success_url),
    metadata: { userId: user.id },
  };
  if (units) payload.units = units;
  if (typeof body.discount_code === "string" && body.discount_code) payload.discount_code = body.discount_code;
  if (email) payload.customer = { email };

  try {
    const checkout = await creemRequest(mode, key, "POST", "/checkouts", payload);
    if (typeof checkout.checkout_url !== "string") throw new CreemRequestError(200);
    return {
      status: 200,
      body: { checkout_id: checkout.id, checkout_url: checkout.checkout_url, status: checkout.status, mode: checkout.mode },
    };
  } catch (error: unknown) {
    return creemFailure("creem-checkout", error);
  }
}

/** Local columns a Creem response or event may set; keys never come from the request. */
export interface SubscriptionFields {
  status?: string;
  plan_tier?: string;
  creem_product_id?: string;
  current_period_start?: string;
  current_period_end?: string;
  cancel_at_period_end?: number;
  canceled_at?: string | null;
  failed_payment_attempts?: number;
}

// The client and getPlanTier only count active, trialing, paused and past_due, so Creem's
// scheduled_cancel must not be written as a status: the user keeps access until the period ends.
const LOCAL_STATUSES = new Set(["active", "canceled", "unpaid", "paused", "trialing", "past_due", "expired", "incomplete"]);

export function productIdOf(data: Json): string {
  if (typeof data.product === "string") return data.product;
  if (isRecord(data.product)) return str(data.product.id);
  if (isRecord(data.order)) {
    if (typeof data.order.product === "string") return data.order.product;
    if (isRecord(data.order.product)) return str(data.order.product.id);
  }
  return "";
}

export function periodFields(data: Json): SubscriptionFields {
  const fields: SubscriptionFields = {};
  if (typeof data.current_period_start_date === "string") fields.current_period_start = data.current_period_start_date;
  if (typeof data.current_period_end_date === "string") fields.current_period_end = data.current_period_end_date;
  return fields;
}

/** What a Creem subscription object says about the local row. */
export function mirrorFields(data: Json): SubscriptionFields {
  const fields = periodFields(data);
  if (data.status === "scheduled_cancel") fields.cancel_at_period_end = 1;
  else if (typeof data.status === "string" && LOCAL_STATUSES.has(data.status)) fields.status = data.status;
  if (typeof data.canceled_at === "string") fields.canceled_at = data.canceled_at;
  const productId = productIdOf(data);
  if (productId) {
    fields.creem_product_id = productId;
    fields.plan_tier = tierForProduct(productId);
  }
  return fields;
}

export async function updateSubscription(db: DbPort, column: "id" | "creem_subscription_id", value: string, fields: SubscriptionFields): Promise<number> {
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return 0;
  const sets = entries.map(([name]) => `${name} = ?`).join(", ");
  const result = await db
    .prepare(`UPDATE subscriptions SET ${sets}, updated_at = ? WHERE ${column} = ?`)
    .bind(...entries.map(([, v]) => v), new Date().toISOString(), value)
    .run();
  return result.meta.changes;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  creem_subscription_id: string | null;
  creem_customer_id: string | null;
  mode: string;
}

const MANAGE_ACTIONS = new Set(["get_status", "cancel", "pause", "resume", "upgrade", "update", "get_customer_portal", "get_products"]);

export async function manageSubscription(db: DbPort, env: CreemEnv, userId: string, body: Json): Promise<BillingResult> {
  const action = str(body.action);
  if (!MANAGE_ACTIONS.has(action)) return { status: 400, body: { error: `Unknown action: ${action}` } };

  if (action === "get_products") {
    const mode = checkoutMode(env);
    const key = apiKey(env, mode);
    if (!key) return unconfigured();
    try {
      return { status: 200, body: await creemRequest(mode, key, "GET", "/products/search") };
    } catch (error: unknown) {
      return creemFailure("creem-manage", error);
    }
  }

  if (body.mode !== undefined && body.mode !== "live" && body.mode !== "test") {
    return { status: 400, body: { error: "Invalid mode" } };
  }
  const modeFilter = body.mode === undefined ? "" : " AND mode = ?";
  const binds: unknown[] = body.mode === undefined ? [userId] : [userId, body.mode];
  const row = await db
    .prepare(
      `SELECT id, user_id, creem_subscription_id, creem_customer_id, mode FROM subscriptions WHERE user_id = ? AND status IN ('active', 'trialing', 'past_due', 'paused')${modeFilter} ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(...binds)
    .first<SubscriptionRow>();
  if (!row) return { status: 404, body: { error: "No active subscription found" } };

  const mode: CreemMode = row.mode === "test" ? "test" : "live";
  const key = apiKey(env, mode);
  if (!key) return unconfigured();

  try {
    if (action === "get_customer_portal") {
      const customerId = row.creem_customer_id;
      if (!customerId) return { status: 400, body: { error: "No billing account linked" } };
      if (body.customer_id !== undefined && body.customer_id !== customerId) {
        return { status: 403, body: { error: "Unauthorized access to customer portal" } };
      }
      const portal = await creemRequest(mode, key, "POST", "/customers/billing", { customer_id: customerId });
      if (typeof portal.customer_portal_link !== "string") throw new CreemRequestError(200);
      return { status: 200, body: { url: portal.customer_portal_link } };
    }

    const subId = row.creem_subscription_id;
    if (!subId) return { status: 400, body: { error: "Subscription is not linked to Creem" } };
    const path = `/subscriptions/${encodeURIComponent(subId)}`;
    let local: SubscriptionFields = {};
    let creem: Json;
    let message: string;

    if (action === "get_status") {
      creem = await creemRequest(mode, key, "GET", `/subscriptions?subscription_id=${encodeURIComponent(subId)}`);
      await updateSubscription(db, "id", row.id, mirrorFields(creem));
      const subscription = await db.prepare("SELECT * FROM subscriptions WHERE id = ?").bind(row.id).first();
      return { status: 200, body: { subscription, creem_data: creem } };
    }

    if (action === "cancel") {
      const cancelMode = body.cancel_mode ?? "scheduled";
      if (cancelMode !== "scheduled" && cancelMode !== "immediate") return { status: 400, body: { error: "Invalid cancel_mode" } };
      const cancelBody: Json = { mode: cancelMode };
      if (cancelMode === "scheduled" && (body.on_execute === "cancel" || body.on_execute === "pause")) cancelBody.onExecute = body.on_execute;
      creem = await creemRequest(mode, key, "POST", `${path}/cancel`, cancelBody);
      local =
        cancelMode === "immediate"
          ? { status: "canceled", canceled_at: new Date().toISOString(), cancel_at_period_end: 0 }
          : { cancel_at_period_end: 1 };
      message = cancelMode === "immediate" ? "Subscription canceled immediately" : "Subscription will cancel at period end";
    } else if (action === "pause") {
      creem = await creemRequest(mode, key, "POST", `${path}/pause`);
      local = { status: "paused" };
      message = "Subscription paused";
    } else if (action === "resume") {
      creem = await creemRequest(mode, key, "POST", `${path}/resume`);
      local = { status: "active", cancel_at_period_end: 0 };
      message = "Subscription resumed";
    } else if (action === "upgrade") {
      if (typeof body.product_id !== "string" || !CHECKOUT_PRODUCTS[mode].has(body.product_id)) {
        return { status: 400, body: { error: "Invalid product_id" } };
      }
      const upgradeBody: Json = { product_id: body.product_id };
      if (typeof body.update_behavior === "string") upgradeBody.update_behavior = body.update_behavior;
      creem = await creemRequest(mode, key, "POST", `${path}/upgrade`, upgradeBody);
      message = "Subscription upgrade initiated";
    } else {
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return { status: 400, body: { error: "items array is required for update" } };
      }
      const updateBody: Json = { items: body.items };
      if (typeof body.update_behavior === "string") updateBody.update_behavior = body.update_behavior;
      creem = await creemRequest(mode, key, "POST", path, updateBody);
      message = "Subscription updated";
    }

    await updateSubscription(db, "id", row.id, { ...local, ...mirrorFields(creem) });
    return { status: 200, body: { success: true, message, creem_data: creem } };
  } catch (error: unknown) {
    return creemFailure("creem-manage", error);
  }
}
