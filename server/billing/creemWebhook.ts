// The signed Creem webhook: signature check, event mapping into subscriptions, and the
// deduplicated delivery log. Checkout, management and the shared row helpers live in creem.ts.
import type { DbPort } from "../db/port";
import {
  isRecord,
  mirrorFields,
  periodFields,
  productIdOf,
  str,
  tierForProduct,
  updateSubscription,
  type BillingResult,
  type CreemEnv,
  type CreemMode,
  type Json,
  type SubscriptionFields,
} from "./creem";

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmacHex(secret: string, body: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when `header` is the hex HMAC-SHA256 of the raw body under one of `secrets`, tried in order. */
export async function verifyCreemSignature(rawBody: string, header: string | null, secrets: readonly (string | undefined)[]): Promise<boolean> {
  if (!header) return false;
  const given = header.trim().toLowerCase();
  for (const secret of secrets) {
    if (secret && timingSafeEqual(await hmacHex(secret, rawBody), given)) return true;
  }
  return false;
}

export interface CreemEvent {
  type: string;
  data: Json;
  /** Mode of the row the event creates: the object's mode, else the mode of the secret that signed it. */
  mode: CreemMode;
}

/** A failure whose message is ours and safe to log; anything else is logged by name only. */
class WebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookError";
  }
}

function subscriptionIdOf(data: Json): string {
  if (typeof data.subscription === "string") return data.subscription;
  if (isRecord(data.subscription) && typeof data.subscription.id === "string") return data.subscription.id;
  return str(data.subscription_id) || str(data.id);
}

function metadataOf(data: Json): Json {
  if (isRecord(data.metadata)) return data.metadata;
  if (isRecord(data.subscription) && isRecord(data.subscription.metadata)) return data.subscription.metadata;
  return {};
}

function customerIdOf(data: Json): string | null {
  if (typeof data.customer === "string") return data.customer;
  if (isRecord(data.customer) && typeof data.customer.id === "string") return data.customer.id;
  return null;
}

/**
 * Update first, insert only when no row has this Creem id. ON CONFLICT would need the 0004
 * unique index, which prod-schema.sql (tables only) does not carry and production may lack
 * when this code ships first. With the index, a concurrent duplicate insert throws, the
 * webhook answers 500, and Creem's retry takes the update path.
 */
async function upsertSubscription(db: DbPort, event: CreemEvent, userId: string, subId: string, status: string): Promise<void> {
  const { data } = event;
  const productId = productIdOf(data) || null;
  const tier = productId ? tierForProduct(productId) : null;
  const periods = periodFields(data);
  const customerId = customerIdOf(data);
  const metadata = JSON.stringify(metadataOf(data));
  const now = new Date().toISOString();
  const updated = await db
    .prepare(
      `UPDATE subscriptions SET
         creem_customer_id = COALESCE(?, creem_customer_id),
         creem_product_id = COALESCE(?, creem_product_id),
         plan_tier = COALESCE(?, plan_tier),
         status = ?,
         current_period_start = COALESCE(?, current_period_start),
         current_period_end = COALESCE(?, current_period_end),
         metadata = ?,
         mode = ?,
         failed_payment_attempts = 0,
         updated_at = ?
       WHERE creem_subscription_id = ?`,
    )
    .bind(customerId, productId, tier, status, periods.current_period_start ?? null, periods.current_period_end ?? null, metadata, event.mode, now, subId)
    .run();
  if (updated.meta.changes > 0) return;
  await db
    .prepare(
      `INSERT INTO subscriptions (id, user_id, creem_customer_id, creem_subscription_id, creem_product_id, plan_tier, status,
         current_period_start, current_period_end, cancel_at_period_end, canceled_at, metadata, created_at, updated_at, mode, failed_payment_attempts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?, 0)`,
    )
    .bind(
      crypto.randomUUID(),
      userId,
      customerId,
      subId,
      productId,
      tier ?? "pro",
      status,
      periods.current_period_start ?? null,
      periods.current_period_end ?? null,
      metadata,
      now,
      now,
      event.mode,
    )
    .run();
}

/** The metadata userId of an event, when it names an existing account. */
async function existingUserId(db: DbPort, data: Json): Promise<string | null> {
  const userId = metadataOf(data).userId;
  if (typeof userId !== "string" || userId === "") return null;
  return (await db.prepare("SELECT id FROM profiles WHERE id = ?").bind(userId).first()) ? userId : null;
}

async function recordPaymentFailure(db: DbPort, subId: string): Promise<void> {
  const row = await db
    .prepare("SELECT id, user_id, failed_payment_attempts FROM subscriptions WHERE creem_subscription_id = ?")
    .bind(subId)
    .first<{ id: string; user_id: string; failed_payment_attempts: number | null }>();
  if (!row) return;
  const attempts = (row.failed_payment_attempts ?? 0) + 1;
  const suspended = attempts >= 3;
  await updateSubscription(db, "id", row.id, { failed_payment_attempts: attempts, status: suspended ? "unpaid" : "past_due" });
  const title = suspended ? "Akun Diskors (Pembayaran Gagal)" : "Pembayaran Gagal";
  const text = suspended
    ? "Pembayaran gagal setelah 3 percobaan. Layanan langganan Anda telah dihentikan sementara. Harap segera memperbarui metode pembayaran."
    : `Pembayaran langganan Anda gagal (Percobaan ${attempts}). Mohon perbarui metode pembayaran Anda agar layanan tidak terputus.`;
  await db
    .prepare(
      "INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at, body, reference_type, reference_id) VALUES (?, ?, 'subscription', ?, NULL, 0, ?, ?, 'billing', ?)",
    )
    .bind(crypto.randomUUID(), row.user_id, title, new Date().toISOString(), text, row.id)
    .run();
}

/** Applies one verified event to D1. Returns false for an event type it does not handle. */
export async function applyCreemEvent(db: DbPort, event: CreemEvent): Promise<boolean> {
  const { type, data } = event;
  const subId = subscriptionIdOf(data);
  const bySubId = async (fields: SubscriptionFields): Promise<void> => {
    if (subId) await updateSubscription(db, "creem_subscription_id", subId, fields);
  };

  switch (type) {
    case "checkout.completed": {
      const userId = await existingUserId(db, data);
      if (!userId) throw new WebhookError("checkout user not found");
      if (!subId) throw new WebhookError("checkout without subscription id");
      await upsertSubscription(db, event, userId, subId, "active");
      return true;
    }
    case "subscription.trialing": {
      const userId = await existingUserId(db, data);
      if (subId && userId) await upsertSubscription(db, event, userId, subId, "trialing");
      else await bySubId({ ...periodFields(data), status: "trialing" });
      return true;
    }
    case "subscription.active": {
      const productId = productIdOf(data);
      await bySubId({
        ...periodFields(data),
        status: "active",
        cancel_at_period_end: 0,
        canceled_at: null,
        failed_payment_attempts: 0,
        ...(productId ? { creem_product_id: productId, plan_tier: tierForProduct(productId) } : {}),
      });
      return true;
    }
    case "subscription.paid":
      await bySubId({ ...periodFields(data), status: "active", failed_payment_attempts: 0 });
      return true;
    case "subscription.canceled": {
      const current = subId
        ? await db.prepare("SELECT status, canceled_at FROM subscriptions WHERE creem_subscription_id = ?").bind(subId).first<{ status: string; canceled_at: string | null }>()
        : null;
      if (current?.status === "canceled" && current.canceled_at) return true;
      await bySubId({ status: "canceled", canceled_at: str(data.canceled_at) || new Date().toISOString() });
      return true;
    }
    case "subscription.scheduled_cancel":
      await bySubId({ ...periodFields(data), cancel_at_period_end: 1 });
      return true;
    case "subscription.update":
      await bySubId(mirrorFields(data));
      return true;
    case "subscription.expired":
    case "subscription.unpaid":
    case "subscription.past_due":
    case "subscription.incomplete":
    case "subscription.paused":
      await bySubId({ ...periodFields(data), status: type.slice("subscription.".length) });
      return true;
    case "refund.created":
      // Only a full refund ends the plan; a partial one stays in the event log for review.
      if (data.full === true || data.refund_type === "full" || data.status === "fully_refunded") {
        await bySubId({ status: "canceled", plan_tier: "free", canceled_at: new Date().toISOString() });
      }
      return true;
    case "dispute.created":
      await bySubId({ status: "past_due" });
      return true;
    case "subscription.payment_failed":
    case "payment.failed":
    case "invoice.payment_failed":
      if (subId) await recordPaymentFailure(db, subId);
      return true;
    default:
      return false;
  }
}

// A request over the Workers CPU limit is killed between its claim and processed = 1; without a
// takeover every Creem retry of that event would be answered as a duplicate.
const STALE_CLAIM_MS = 120_000;

/** Takes over an unprocessed claim older than STALE_CLAIM_MS; the created_at guard lets one retry win. */
async function reclaimStale(db: DbPort, eventId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT processed, created_at FROM subscription_webhook_logs WHERE id = ?")
    .bind(eventId)
    .first<{ processed: number | null; created_at: string | null }>();
  if (!row || row.processed !== 0 || !row.created_at) return false;
  if (!(Date.now() - Date.parse(row.created_at) > STALE_CLAIM_MS)) return false;
  const taken = await db
    .prepare("UPDATE subscription_webhook_logs SET created_at = ? WHERE id = ? AND processed = 0 AND created_at = ?")
    .bind(new Date().toISOString(), eventId, row.created_at)
    .run();
  return taken.meta.changes === 1;
}

function eventMode(data: Json, signedWith: CreemMode): CreemMode {
  if (data.mode === "prod" || data.mode === "live") return "live";
  if (data.mode === "test" || data.mode === "sandbox") return "test";
  return signedWith;
}

async function sha256Hex(text: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/**
 * Verifies, records and applies one Creem delivery. The log row (id = Creem event id, or the
 * SHA-256 of the body) is the dedupe key: a repeat answers 200 and changes nothing. When applying
 * fails, the row is removed and the answer is 500, so Creem's retry is applied instead of skipped.
 * A claim left unprocessed by a killed request is taken over once it is stale (reclaimStale).
 */
export async function handleCreemWebhook(db: DbPort, env: CreemEnv, rawBody: string, signature: string | null): Promise<BillingResult> {
  let signedWith: CreemMode | null = null;
  if (await verifyCreemSignature(rawBody, signature, [env.CREEM_WEBHOOK_SECRET])) signedWith = "live";
  else if (await verifyCreemSignature(rawBody, signature, [env.CREEM_WEBHOOK_SECRET_TEST])) signedWith = "test";
  if (!signedWith) {
    if (!env.CREEM_WEBHOOK_SECRET && !env.CREEM_WEBHOOK_SECRET_TEST) console.log("[api/functions] creem-webhook: no webhook secret configured");
    return { status: 401, body: { error: "Unauthorized" } };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: "Invalid JSON" } };
  }
  if (!isRecord(raw)) return { status: 400, body: { error: "Invalid JSON" } };

  const type = str(raw.eventType) || str(raw.event_type) || "unknown";
  const data = isRecord(raw.object) ? raw.object : isRecord(raw.data) ? raw.data : raw;
  const eventId = str(raw.id) || (await sha256Hex(rawBody));

  const claim = await db
    .prepare(
      "INSERT OR IGNORE INTO subscription_webhook_logs (id, event_type, creem_subscription_id, payload, processed, error_message, created_at) VALUES (?, ?, ?, ?, 0, NULL, ?)",
    )
    .bind(eventId, type, subscriptionIdOf(data) || null, rawBody, new Date().toISOString())
    .run();
  if (claim.meta.changes === 0 && !(await reclaimStale(db, eventId))) {
    return { status: 200, body: { received: true, duplicate: true } };
  }

  try {
    const handled = await applyCreemEvent(db, { type, data, mode: eventMode(data, signedWith) });
    if (!handled) console.log("[api/functions] creem-webhook: unhandled event type", type);
    await db.prepare("UPDATE subscription_webhook_logs SET processed = 1 WHERE id = ?").bind(eventId).run();
    return { status: 200, body: { received: true, event_type: type } };
  } catch (error: unknown) {
    await db.prepare("DELETE FROM subscription_webhook_logs WHERE id = ?").bind(eventId).run();
    console.log("[api/functions] creem-webhook failed:", type, error instanceof WebhookError ? error.message : error instanceof Error ? error.name : typeof error);
    return { status: 500, body: { error: "Webhook processing failed" } };
  }
}
