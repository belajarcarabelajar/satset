# Subscription Lifecycle Audit

This document outlines the detailed states, lifecycle transitions, and Creem integration coverage for subscriptions within the Satset Notetaking app.

---

## 1. Subscription Plans & Pricing

- **Billing types**: Recurring (monthly/yearly) via Creem products.
- **Tiers**: Free (freemium) → Pro → Team.
- **Billing periods**: `every-month` and `every-year` (mapped in `PLAN_PRODUCTS`).
- **Seat-based**: Supported via `units` parameter passed through checkout.
- **Product IDs** are whitelisted in both `creem-checkout` and `creem-webhook` edge functions.
- **Discount codes**: Supported at checkout via `discountCode` parameter (percentage or fixed amount, with duration options: once / forever / repeating).

## 2. Sign-Up (Initial Checkout)

- **Action**: User selects a plan (Pro or Team) and completes checkout on Creem.
- **Edge Function**: `creem-checkout` validates product ID, checks for duplicate active subscriptions, and creates a Creem checkout session.
- **Webhook**: `checkout.completed`
- **Behavior**: An `active` subscription entry is upserted in `subscriptions`. `failed_payment_attempts` is initialized/reset to `0`. A welcome notification is generated via the DB trigger `handle_subscription_status_change()`.

## 3. Checkout & Payment Processing

- **Checkout creation**: Via `creem-checkout` edge function (Supabase Edge Function, called from client via `supabase.functions.invoke`).
- **Hosted checkout**: Creem's hosted page (`checkout.creem.io`) handles payment collection.
- **Success URL**: Validated against an allowlist to prevent open redirect attacks.
- **Metadata passthrough**: `userId` (and optional `units`) are passed through checkout metadata and persisted through webhook → database.
- **Discount codes**: Passed via `discountCode` parameter in the checkout payload.
- **Race condition guard**: Pending checkouts within 5 minutes are detected to prevent duplicates.

## 4. Plan Changes (Upgrade/Downgrade)

- **Action**: User opts to change tiers within the app via `SubscriptionManager`.
- **API Call**: Invokes Edge Function `creem-manage` → `action: "upgrade"`.
- **Proration Behaviors**: Three update behaviors supported:
  - `proration-charge-immediately` — charge prorated difference now, new billing cycle starts.
  - `proration-charge` — credit applied to next invoice, maintain current cycle.
  - `proration-none` — change applied on next cycle, no immediate charges.
- **Subscription Update**: Invokes `creem-manage` → `action: "update"` for seat/unit changes with `items` array and `update_behavior`.
- **Webhook**: `subscription.update`
- **Behavior**: The `plan_tier` and period dates are updated locally. The DB trigger notifies the user of the successful plan change.

## 5. Subscription Lifecycle States

All **9 status states** tracked:

| Status | Description | Terminal? |
|---|---|---|
| `active` | Subscription is active and paid | No |
| `trialing` | Free trial period, full access granted | No |
| `paused` | Billing paused, features suspended | No |
| `past_due` | Payment failed, grace period active (<3 attempts) | No |
| `unpaid` | 3+ failed payment attempts, features suspended | No |
| `incomplete` | 23-hour payment confirmation window | No |
| `expired` | Period ended without payment, retries may still happen | No |
| `canceled` | Subscription terminated (immediate or end-of-period) | Yes |
| `inactive` | Legacy/fallback state | Yes |

Additionally, `scheduled_cancel` is represented as `active` + `cancel_at_period_end: true`.

## 6. Trial Periods

- **Webhook**: `subscription.trialing`
- **Behavior**: Local status becomes `trialing`, which acts identically to `active` for feature access checks but displays differently to the user.
- **Client-side guard**: `isTrialPeriodExpired()` checks `current_period_end` to catch stale trialing status when Creem webhook is delayed.
- **Maturation**: Trial ends → Creem charges → status transitions from `trialing` to `active` via `subscription.active` or `subscription.paid` webhooks.
- **Cancellation during trial**: Customer can cancel during trial without charge.

## 7. Cancellation & Renewal

- **Cancel (Scheduled)**: Sets `cancel_at_period_end: true`. Status remains `active` until period ends.
- **Cancel (Immediate)**: Sets status to `canceled` with `canceled_at` timestamp immediately.
- **Resume**: Clears `cancel_at_period_end` via `creem-manage` → `action: "resume"`.
- **Webhooks**: `subscription.canceled` (terminal), `subscription.scheduled_cancel` (active until period end).
- **Duplicate protection**: Handler skips if subscription is already in `canceled` state with a `canceled_at` timestamp.

## 8. Pause/Resume

- **Pause**: `creem-manage` → `action: "pause"`. No charges processed, billing on hold.
- **Resume**: `creem-manage` → `action: "resume"`. Subscription reactivated.
- **Webhooks**: `subscription.paused` → sets status to `paused`.

## 9. Failed Payments & Retry Logic (Dunning)

- **Webhook**: `subscription.payment_failed` / `payment.failed` / `invoice.payment_failed`
- **Grace Period**: 3 attempts before suspension.
  - **Attempt < 3**: Status shifts to `past_due`. Notification sent to user to update payment method.
  - **Attempt ≥ 3 (Suspension)**: Status set to `unpaid`. Critical notification dispatched. Features suspended.
- **Recovery**: When payment succeeds, `subscription.paid` fires → `failed_payment_attempts` reset to `0`, status returns to `active`.

## 10. Expired Subscriptions

- **Webhook**: `subscription.expired`
- **Behavior**: Status set to `expired`. **Plan tier is NOT downgraded** — Creem may still retry the charge. Only `subscription.canceled` is treated as terminal.
- **Important**: Do NOT treat `expired` as a final state. Retries may still happen after expiry.

## 11. Refunds

- **Webhook**: `refund.created`
- **Full refund**: Subscription canceled and plan tier downgraded to `free` immediately.
- **Partial refund**: Subscription kept active, flagged in webhook logs as `refund.partial_flagged` for manual review.

## 12. Disputes

- **Webhook**: `dispute.created`
- **Behavior**: If linked to a subscription, status set to `past_due`. Logged with dispute reason for audit trail. Telegram alert sent.

## 13. Customer Self-Service Portal

- **Portal generation**: Via `creem-manage` → `action: "get_customer_portal"`.
- **Security**: Customer ID ownership verified against authenticated user's subscription before generating portal link.
- **Portal capabilities**: View/manage subscription, update payment method, view billing info.
- **Simulated subscription guard**: Portal is unavailable for simulated/test subscriptions (sub_test_*).

## 14. Webhook Event Coverage

All **15 event types** handled:

| Event | Handler | DB Action |
|---|---|---|
| `checkout.completed` | `handleCheckoutCompleted` | Upsert new subscription (`active`) |
| `subscription.active` | `handleSubscriptionActive` | Update to `active`, reset failed attempts |
| `subscription.paid` | `handleSubscriptionPaid` | Update to `active`, reset failed attempts |
| `subscription.canceled` | `handleSubscriptionCanceled` | Update to `canceled` |
| `subscription.scheduled_cancel` | `handleSubscriptionScheduledCancel` | Set `cancel_at_period_end: true` |
| `subscription.expired` | `handleSubscriptionExpired` | Update to `expired` (non-terminal) |
| `subscription.unpaid` | `handleSubscriptionUnpaid` | Update to `unpaid` |
| `subscription.trialing` | `handleSubscriptionTrialing` | Upsert with `trialing` status |
| `subscription.paused` | `handleSubscriptionPaused` | Update to `paused` |
| `subscription.incomplete` | `handleSubscriptionIncomplete` | Update to `incomplete` |
| `subscription.past_due` | `handleSubscriptionPastDue` | Update to `past_due` |
| `subscription.update` | `handleSubscriptionUpdate` | Update plan_tier and period dates |
| `subscription.payment_failed` | `handleSubscriptionPaymentFailed` | Increment attempts, set `past_due`/`unpaid` |
| `refund.created` | `handleRefundCreated` | Full: cancel + downgrade / Partial: flag |
| `dispute.created` | `handleDisputeCreated` | Set `past_due`, log dispute |

**Security**: HMAC-SHA256 signature verification enforced on every request. Idempotency check prevents duplicate processing.

## 15. License Keys

- **Activate**: `creem-manage` → `action: "activate_license"` (key + instance_name → instance ID).
- **Validate**: `creem-manage` → `action: "validate_license"` (key → status: active/inactive/expired/disabled).
- **Deactivate**: `creem-manage` → `action: "deactivate_license"` (key + instance_id).

## 16. Discount Codes

- **Create**: `creem-manage` → `action: "create_discount"` (product_id, type: percentage/fixed, amount, duration, code, max_redemptions, expiry_date).
- **Get**: `creem-manage` → `action: "get_discount"` (discount_id).
- **Delete**: `creem-manage` → `action: "delete_discount"` (discount_id).
- **Checkout integration**: Discount codes passed via `discountCode` parameter in checkout session.

## 17. Security & Environment

- **Webhook signature**: HMAC-SHA256 via `creem-signature` header, verified against `CREEM_WEBHOOK_SECRET` (live) and `CREEM_WEBHOOK_SECRET_TEST` (test).
- **Redirect protection**: Success URL validated against allowlist to prevent open redirect.
- **Product ID whitelist**: Only known product IDs accepted at checkout.
- **API key management**: `CREEM_API_KEY` (live) and `CREEM_API_KEY_TEST` (test) via environment variables.
- **Test mode**: Controlled via `CREEM_TEST_MODE` env var. API base switches between `api.creem.io` and `test-api.creem.io`.
- **Rate limiting**: 10 req/min for checkout, 30 req/min for manage, 100 req/min for webhooks.
- **Telegram alerts**: Sent on suspicious webhook activity and processing failures.

## 18. Transactions

- **Get transactions**: `creem-manage` → `action: "get_transactions"` (enforces ownership via subscription's customer ID).
- **Get customer**: `creem-manage` → `action: "get_customer"` (enforces ownership).

## Conclusion

The system uses the Creem webhook handler as the absolute source of truth. The retry logic provides a buffer (Grace Period) of exactly 3 attempts for failed payments before suspending services (`unpaid`), minimizing disruptive user experiences while protecting against delinquency. The `subscription.expired` event is treated as non-terminal — plan tier is preserved to allow automatic recovery on successful payment retry.
