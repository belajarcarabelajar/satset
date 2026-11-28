import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { usePlanStatus } from "@/hooks/usePlanStatus";
import { queryKeys } from "@/lib/queryKeys";
import type { PlanTier, SubscriptionStatus, SubscriptionMode, Subscription, UsageLimit, CancelOptions, UseSubscriptionOptions } from '@/types/subscription';

export type { PlanTier, SubscriptionStatus, SubscriptionMode, Subscription, UsageLimit, CancelOptions, UseSubscriptionOptions };

// Feature gates: which tier can access which feature
const FEATURE_GATES: Record<string, PlanTier[]> = {
  // Free features (available to all)
  "basic_notes": ["free", "pro", "team"],
  "encryption": ["free", "pro", "team"],
  "pwa_offline": ["free", "pro", "team"],
  "dark_mode": ["free", "pro", "team"],

  // Pro features
  "unlimited_notes": ["pro", "team"],
  "telegram_integration": ["pro", "team"],
  "obsidian_sync": ["pro", "team"],
  "advanced_analytics": ["pro", "team"],
  "audio_transcription": ["pro", "team"],
  "ai_title_generation": ["pro", "team"],
  "forum_posting": ["pro", "team"],
  "export_bulk": ["pro", "team"],
  "voice_recording": ["pro", "team"],

  // Team features
  "priority_support": ["team"],
  "team_collaboration": ["team"],
  "custom_branding": ["team"],
};

export const USAGE_LIMITS: Record<PlanTier, Record<string, UsageLimit>> = {
  free: {
    note_limit: { limit: 50, period: "lifetime", label: "Note Storage" },
    ai_title: { limit: 10, period: "daily", label: "AI Title Generation" },
    ai_labels: { limit: 10, period: "daily", label: "AI Labels Generation" },
    ai_summarizer: { limit: 10, period: "monthly", label: "AI Summarizer" },
    ai_writing_assistant: { limit: 10, period: "monthly", label: "Writing Assistant" },
    voice_transcription: { limit: 10, period: "monthly", label: "Voice Transcription (mins)" },
  },
  pro: {
    note_limit: { limit: -1, period: "lifetime", label: "Note Storage" },
    ai_title: { limit: -1, period: "daily", label: "AI Title Generation" },
    ai_labels: { limit: -1, period: "daily", label: "AI Labels Generation" },
    ai_summarizer: { limit: 100, period: "monthly", label: "AI Summarizer" },
    ai_writing_assistant: { limit: 100, period: "monthly", label: "Writing Assistant" },
    voice_transcription: { limit: 100, period: "monthly", label: "Voice Transcription (mins)" },
  },
  team: {
    note_limit: { limit: -1, period: "lifetime", label: "Note Storage" },
    ai_title: { limit: -1, period: "daily", label: "AI Title Generation" },
    ai_labels: { limit: -1, period: "daily", label: "AI Labels Generation" },
    ai_summarizer: { limit: 1000, period: "monthly", label: "AI Summarizer" },
    ai_writing_assistant: { limit: 1000, period: "monthly", label: "Writing Assistant" },
    voice_transcription: { limit: 1000, period: "monthly", label: "Voice Transcription (mins)" },
  },
};


// ─── Real Creem Product IDs ───
export const PLAN_PRODUCTS: Record<string, { monthly: string; yearly: string }> = {
  pro: {
    monthly: "prod_1IL3uQWDELAPcDReuIESmR",
    yearly: "prod_2U11ADrUYqvhkIDHnL89US",
  },
  team: {
    monthly: "prod_55ktYniv6TFR0AVEW84P5t",
    yearly: "prod_1zVUGTtZR4PF1l7KHMQznT",
  },
};

// Plan pricing (display only)
export const PLAN_PRICING: Record<string, { monthly: number; yearly: number; currency: string }> = {
  free: { monthly: 0, yearly: 0, currency: "USD" },
  pro: { monthly: 8, yearly: 6, currency: "USD" },
  team: { monthly: 10, yearly: 8, currency: "USD" },
};

// Plan features for display
export const PLAN_FEATURES: Record<string, string[]> = {
  free: [
    "Basic notes with encryption",
    "PWA offline support",
    "Dark mode",
    "Up to 50 notes",
  ],
  pro: [
    "Everything in Free",
    "Unlimited notes",
    "Telegram integration",
    "Obsidian sync",
    "AI title generation",
    "Audio transcription",
    "Voice recording",
    "Advanced analytics",
    "Forum posting",
    "Bulk export",
  ],
  team: [
    "Everything in Pro",
    "Team collaboration",
    "Priority support",
    "Custom branding",
    "Admin dashboard",
  ],
};

// ─── Detect simulated (local-only) subscriptions ───
// Simulated test subscriptions have IDs like "sub_test_1234567890"
// They only exist in the local DB, not on Creem's API
function isSimulatedSubscription(subscriptionId: string | null): boolean {
  if (!subscriptionId) return false;
  return subscriptionId.startsWith("sub_test_");
}

// ─── Client-side trial expiry check ───
// Guards against stale "trialing" status when Creem webhook
// for subscription.expired was missed or delayed.
function isTrialPeriodExpired(subscription: Subscription | null): boolean {
  if (!subscription) return false;
  if (subscription.status !== "trialing") return false;
  if (!subscription.current_period_end) return false;
  return new Date(subscription.current_period_end) < new Date();
}

// ─── Status display label ───
// Maps subscription status to a human-readable label.
// Accounts for the "active but scheduled to cancel" edge case
// that Creem represents as a separate event (subscription.scheduled_cancel)
// but we store locally as cancel_at_period_end: true.
export function getStatusLabel(status: SubscriptionStatus, cancelAtPeriodEnd?: boolean): string {
  if (status === "active" && cancelAtPeriodEnd) return "Canceling at period end";
  const labels: Record<SubscriptionStatus, string> = {
    active: "Active",
    inactive: "Inactive",
    canceled: "Canceled",
    past_due: "Past Due",
    unpaid: "Unpaid",
    trialing: "Trial",
    paused: "Paused",
    scheduled_cancel: "Scheduled Cancel",
    incomplete: "Incomplete",
    expired: "Expired",
  };
  return labels[status] || status;
}

export function useSubscription(options: UseSubscriptionOptions = {}) {
  const { mode = "live" } = options;
  const queryClient = useQueryClient();
  const { user } = useSupabaseAuth();

  // ─── Fetch subscription (filtered by mode) ───
  const {
    data: subscription,
    isLoading,
    error,
    refetch: refetchSub,
  } = useQuery({
    queryKey: queryKeys.subscription(mode),
    queryFn: async (): Promise<Subscription | null> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.from("subscriptions") as any)
        .select("*")
        .eq("mode", mode)
        .in("status", ["active", "trialing", "paused", "past_due"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.log("[ERROR]", "Subscription fetch error:", error);
        return null;
      }
      return data as Subscription | null;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  // ─── Fetch ANY subscription history (to detect used trials) ───
  const {
    data: hasUsedTrialData,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ["subscription-history", mode, user?.id],
    queryFn: async (): Promise<boolean> => {
      if (!user) return false;
      const { count, error } = await supabase
        .from("subscriptions")
        .select('*', { count: 'exact', head: true })
        .eq("mode", mode)
        .eq("user_id", user.id);
        
      if (error) {
        console.debug("Failed to check subscription history", error);
        return false;
      }
      return count !== null && count > 0;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  // ─── Derived state ───
  // The server names the creator (CREATOR_USER_ID secret); the client bundle holds no id.
  const planStatus = usePlanStatus();

  /**
   * The creator bypass mechanism ONLY alters state within this hook itself
   * (e.g. currentTier, isActive). It MUST NOT be re-evaluated as an access 
   * guard inside UI components. It is only exposed for visual indicators.
   */
  const isCreatorBypass = planStatus.creator;

  const currentTier: PlanTier = isCreatorBypass ? "team" : (subscription?.plan_tier || "free");
  const isTrialExpired = isCreatorBypass ? false : isTrialPeriodExpired(subscription ?? null);
  const isTrialing = isCreatorBypass ? false : (subscription?.status === "trialing" && !isTrialExpired);
  const isActive = isCreatorBypass ? true : (subscription?.status === "active" || isTrialing);
  const isPro = isActive && (currentTier === "pro" || currentTier === "team");
  const isTeam = isActive && currentTier === "team";
  const isPaused = isCreatorBypass ? false : subscription?.status === "paused";
  const willCancel = isCreatorBypass ? false : subscription?.cancel_at_period_end === true;
  const isScheduledCancel = isActive && willCancel;
  const hasCreemCustomer = isCreatorBypass ? false : !!subscription?.creem_customer_id;
  const isSimulated = isCreatorBypass ? false : isSimulatedSubscription(subscription?.creem_subscription_id ?? null);
  const hasUsedTrial = isCreatorBypass ? false : !!hasUsedTrialData;

  // ─── Feature check ───
  const canUseFeature = (feature: string): boolean => {
    const allowed = FEATURE_GATES[feature];
    if (!allowed) return true;
    if (allowed.includes("free")) return true;
    return isActive && allowed.includes(currentTier);
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.subscription(mode) });
    queryClient.invalidateQueries({ queryKey: ["subscription-history", mode, user?.id] });
  };
  
  const refetch = () => {
    refetchSub();
    refetchHistory();
  };

  // ─── Create checkout ───
  const checkoutMutation = useMutation({
    mutationFn: async ({ productId, units, discountCode }: { productId: string; units?: number; discountCode?: string }) => {
      const { data, error } = await supabase.functions.invoke("creem-checkout", {
        body: { product_id: productId, units, discount_code: discountCode },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      if (data?.checkout_url) {
        window.location.href = data.checkout_url;
      }
    },
  });

  // ─── Cancel (supports immediate & scheduled modes) ───
  const cancelMutation = useMutation({
    mutationFn: async (cancelOptions?: CancelOptions) => {
      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: {
          action: "cancel",
          mode,
          cancel_mode: cancelOptions?.cancelMode || "scheduled",
          on_execute: cancelOptions?.onExecute || "cancel",
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: invalidate,
  });

  // ─── Pause ───
  const pauseMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: { action: "pause", mode },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: invalidate,
  });

  // ─── Resume ───
  const resumeMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: { action: "resume", mode },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: invalidate,
  });

  // ─── Change Plan (Upgrade/Downgrade) ───
  const changePlanMutation = useMutation({
    mutationFn: async ({ productId, units, prorationBehavior = "proration-charge" }: { productId: string, units?: number, prorationBehavior?: string }) => {
      const bodyPayload = units 
        ? { action: "update", items: [{ product_id: productId, units }], mode, update_behavior: prorationBehavior }
        : { action: "upgrade", product_id: productId, mode, update_behavior: prorationBehavior };
        
      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: bodyPayload,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: invalidate,
  });

  // ─── Billing Portal ───
  // Opens Creem-hosted portal where users can manage payment methods,
  // view invoices, and update billing info.
  const billingPortalMutation = useMutation({
    mutationFn: async () => {
      if (!subscription?.creem_customer_id) {
        throw new Error("No billing account linked. This may be a simulated subscription.");
      }

      // ─── Early detection of simulated subscriptions ───
      // Simulated subs (sub_test_*) only exist locally, not on Creem.
      // Calling the API would always 404.
      if (isSimulatedSubscription(subscription?.creem_subscription_id ?? null)) {
        throw new Error(
          "Billing portal is not available for simulated/test subscriptions. " +
          "This feature works with real Creem subscriptions only."
        );
      }

      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: {
          action: "get_customer_portal",
          customer_id: subscription.creem_customer_id,
          mode, // Pass mode so edge function uses correct API base/key
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      const portalUrl = data?.url || data?.portal_url || data?.billing_portal_url;
      if (portalUrl) {
        window.open(portalUrl, "_blank", "noopener,noreferrer");
      }
    },
  });

  // ─── Get Creem status ───
  const statusMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: { action: "get_status", mode },
      });
      if (error) throw error;
      return data;
    },
  });

  // ─── Get products from Creem ───
  const productsMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("creem-manage", {
        body: { action: "get_products" },
      });
      if (error) throw error;
      return data;
    },
  });

  return {
    // State
    subscription,
    currentTier,
    isActive,
    isPro,
    isTeam,
    isTrialing,
    isTrialExpired,
    isPaused,
    willCancel,
    isScheduledCancel,
    hasCreemCustomer,
    isSimulated,
    isCreatorBypass,
    hasUsedTrial,
    isLoading,
    error,
    mode,

    // Feature check
    canUseFeature,

    // Actions
    createCheckout: checkoutMutation.mutateAsync,
    cancelSubscription: cancelMutation.mutateAsync,
    pauseSubscription: pauseMutation.mutateAsync,
    resumeSubscription: resumeMutation.mutateAsync,
    changePlan: changePlanMutation.mutateAsync,
    openBillingPortal: billingPortalMutation.mutateAsync,
    getCreemStatus: statusMutation.mutateAsync,
    getCreemProducts: productsMutation.mutateAsync,
    refetch,

    // Loading states
    isCheckoutLoading: checkoutMutation.isPending,
    isCancelLoading: cancelMutation.isPending,
    isPauseLoading: pauseMutation.isPending,
    isResumeLoading: resumeMutation.isPending,
    isChangePlanLoading: changePlanMutation.isPending,
    isBillingPortalLoading: billingPortalMutation.isPending,

    // Errors
    checkoutError: checkoutMutation.error,
    cancelError: cancelMutation.error,
    billingPortalError: billingPortalMutation.error,
  };
}
