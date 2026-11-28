export type PlanTier = "free" | "pro" | "team";
export type SubscriptionStatus = "active" | "inactive" | "canceled" | "past_due" | "unpaid" | "trialing" | "paused" | "scheduled_cancel" | "incomplete" | "expired";
export type SubscriptionMode = "test" | "live" | "sandbox";

export interface Subscription {
  id: string;
  user_id: string;
  creem_customer_id: string | null;
  creem_subscription_id: string | null;
  creem_product_id: string | null;
  plan_tier: PlanTier;
  status: SubscriptionStatus;
  mode: SubscriptionMode;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface UsageLimit {
  limit: number;
  period: "daily" | "monthly" | "minute" | "lifetime";
  label: string;
}

export interface CancelOptions {
  cancelMode?: "immediate" | "scheduled";
  onExecute?: "cancel" | "pause";
}

export interface UseSubscriptionOptions {
  mode?: SubscriptionMode;
}
