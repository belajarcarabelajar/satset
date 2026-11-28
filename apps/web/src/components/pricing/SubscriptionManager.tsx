/**
 * @file SubscriptionManager.tsx
 * @description Displays the current user's active subscription details and
 * provides actions to manage it: pause, resume, cancel, upgrade, downgrade,
 * and open the Creem billing portal. Rendered on the `/pricing` and `/billing`
 * pages for authenticated users with an active subscription.
 *
 * Uses {@link useSubscription} for subscription state and mutations.
 *
 * Exported: {@link SubscriptionManager}
 *
 * @module components/pricing
 */


import { useState } from "react";
import { useNavigate } from "react-router";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Crown,
  Pause,
  Play,
  XCircle,
  ArrowUp,
  Loader2,
  Calendar,
  AlertTriangle,
  Settings,
  CreditCard,
  FlaskConical,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { PlanTier } from "@/hooks/useSubscription";
import { PLAN_PRODUCTS, PLAN_PRICING } from "@/hooks/useSubscription";
import type { BillingCycle, Currency } from "./PricingData";
import { formatPrice } from "./PricingData";

/**
 * Formats an ISO date string for display in Indonesian locale.
 *
 * @param dateStr - ISO 8601 date string or `null`.
 * @returns Human-readable date string, or `"—"` when `null`.
 */
function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Coloured status badge for a subscription status string.
 *
 * @param props.status - Subscription status key (e.g. `"active"`, `"trialing"`, `"canceled"`).
 */
function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { color: string; label: string }> = {
    active: { color: "bg-green-500/10 text-green-500 border-green-500/20", label: "Active" },
    trialing: { color: "bg-blue-500/10 text-blue-500 border-blue-500/20", label: "Trial" },
    paused: { color: "bg-purple-500/10 text-purple-500 border-purple-500/20", label: "Paused" },
    canceled: { color: "bg-red-500/10 text-red-500 border-red-500/20", label: "Canceled" },
    past_due: { color: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20", label: "Past Due" },
    unpaid: { color: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20", label: "Unpaid" },
    inactive: { color: "bg-gray-500/10 text-gray-500 border-gray-500/20", label: "Inactive" },
    incomplete: { color: "bg-orange-500/10 text-orange-500 border-orange-500/20", label: "Incomplete" },
    expired: { color: "bg-red-500/10 text-red-400 border-red-500/20", label: "Expired" },
  };
  const c = config[status] || config.inactive;
  return <Badge className={c.color}>{c.label}</Badge>;
}

/** Props for the {@link SubscriptionManager} component. */
interface SubscriptionManagerProps {
  /** Currently selected billing cycle, used for upgrade price display. */
  billingCycle: BillingCycle;
  /** Display currency. Defaults to `"USD"`. */
  currency?: Currency;
  /** Dynamic exchange rate for price display. */
  exchangeRate?: number;
}

/**
 * Subscription management panel for authenticated users with an active plan.
 *
 * Renders a card with billing period dates, current status, and action buttons
 * (Pause / Resume / Cancel / Upgrade / Downgrade / Manage Billing Portal).
 * Returns `null` when the user has no active or non-canceled subscription.
 *
 * Side effects: calls mutation functions from {@link useSubscription} and
 * shows toasts on success/failure.
 *
 * @param props - {@link SubscriptionManagerProps}
 */
export function SubscriptionManager({ billingCycle, currency = "USD", exchangeRate }: SubscriptionManagerProps) {
  const { toast } = useToast();
  const [confirmAction, setConfirmAction] = useState<{ type: "cancel" | "pause"; title: string; description: string; onConfirm: () => void } | null>(null);
  const navigate = useNavigate();

  const {
    subscription,
    currentTier,
    isActive,
    isPaused,
    willCancel,
    hasCreemCustomer,
    isSimulated,
    cancelSubscription,
    pauseSubscription,
    resumeSubscription,
    changePlan,
    openBillingPortal,
    isCancelLoading,
    isPauseLoading,
    isResumeLoading,
    isChangePlanLoading,
    isBillingPortalLoading,
    isCreatorBypass,
  } = useSubscription({ mode: "live" });

  const hasSubscription = (!!subscription && subscription.status !== "canceled" && subscription.status !== "inactive") || isCreatorBypass;

  if (!hasSubscription) return null;

  const handleCancel = () => {
    setConfirmAction({
      type: "cancel",
      title: "Cancel subscription?",
      description: "Premium access stays until the end of your billing period. You can re-subscribe anytime.",
      onConfirm: async () => {
        try {
          await cancelSubscription({ cancelMode: "scheduled" });
          toast({ title: "Subscription Canceled", description: "Access continues until end of billing period." });
        } catch (err) {
          toast({ title: "Failed", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
        }
      },
    });
  };

  const handlePause = () => {
    setConfirmAction({
      type: "pause",
      title: "Pause subscription?",
      description: "Premium features will be temporarily disabled. You can resume anytime from your billing page.",
      onConfirm: async () => {
        try {
          await pauseSubscription();
          toast({ title: "Subscription Paused", description: "You can resume anytime." });
        } catch (err) {
          toast({ title: "Failed", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
        }
      },
    });
  };

  const handleResume = async () => {
    try {
      await resumeSubscription();
      toast({ title: "Subscription Resumed!", description: "Premium features are active again." });
    } catch (err) {
      toast({ title: "Failed", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
    }
  };

  const handlePlanChange = async (tier: PlanTier, action: "Upgrade" | "Downgrade") => {
    const cycle = billingCycle === "annual" ? "yearly" : "monthly";
    const productId = PLAN_PRODUCTS[tier]?.[cycle];
    if (!productId) return;
    try {
      // The hook default ("proration-charge") is Creem's update_behavior; the
      // Stripe values sent here before were not part of Creem's vocabulary.
      await changePlan({ productId });
      toast({ title: `${action} Successful!`, description: `You're now on the ${tier.toUpperCase()} plan.` });
    } catch (err) {
      toast({ title: `${action} Failed`, description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
    }
  };

  const handleBillingPortal = async () => {
    try {
      await openBillingPortal();
    } catch (err) {
      toast({ title: "Failed to open billing portal", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
    }
  };

  return (
    <>
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <Card className="border-blue-500/20 bg-linear-to-r from-blue-50/50 to-indigo-50/50 dark:from-blue-900/10 dark:to-indigo-900/10">
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-blue-100 dark:bg-blue-900/30">
                  <Crown className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <CardTitle className="text-lg">
                    Your Current Plan: <span className="capitalize text-blue-600 dark:text-blue-400">{currentTier}</span>
                  </CardTitle>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    ID: <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{isCreatorBypass ? "bypass-mode" : (subscription?.creem_subscription_id || "—")}</code>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isSimulated && (
                  <Badge variant="outline" className="gap-1 text-xs border-amber-300 text-amber-600 dark:border-amber-700 dark:text-amber-400">
                    <FlaskConical className="h-3 w-3" />
                    Simulated
                  </Badge>
                )}
                <StatusBadge status={isCreatorBypass ? "active" : (subscription?.status || "inactive")} />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="bg-white/60 dark:bg-white/5 rounded-lg p-3">
                <span className="text-muted-foreground text-xs uppercase tracking-wide">Period Start</span>
                <div className="font-medium flex items-center gap-1.5 mt-1">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  {formatDate(subscription?.current_period_start || null)}
                </div>
              </div>
              <div className="bg-white/60 dark:bg-white/5 rounded-lg p-3">
                <span className="text-muted-foreground text-xs uppercase tracking-wide">Period End</span>
                <div className="font-medium flex items-center gap-1.5 mt-1">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  {formatDate(subscription?.current_period_end || null)}
                </div>
              </div>
              <div className="bg-white/60 dark:bg-white/5 rounded-lg p-3">
                <span className="text-muted-foreground text-xs uppercase tracking-wide">Status</span>
                <div className="font-medium capitalize mt-1">{isCreatorBypass ? "Active" : subscription?.status}</div>
                {willCancel && (
                  <span className="text-xs text-yellow-600 dark:text-yellow-400 flex items-center gap-1 mt-0.5">
                    <AlertTriangle className="h-3 w-3" /> Will cancel at period end
                  </span>
                )}
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-3 border-t pt-4">
            {isActive && !isCreatorBypass && (
              <>
                {hasCreemCustomer && !isSimulated && (
                  <Button variant="outline" size="sm" onClick={handleBillingPortal} disabled={isBillingPortalLoading} className="gap-2">
                    {isBillingPortalLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <CreditCard className="h-3 w-3" />} Manage Billing
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={handlePause} disabled={isPauseLoading} className="gap-2">
                  {isPauseLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pause className="h-3 w-3" />} Pause
                </Button>

                {currentTier === "pro" && (
                  <Button variant="outline" size="sm" onClick={() => handlePlanChange("team", "Upgrade")} disabled={isChangePlanLoading} className="gap-2 border-blue-300 text-blue-600 hover:bg-blue-50 dark:border-blue-700 dark:text-blue-400 dark:hover:bg-blue-900/20">
                    {isChangePlanLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowUp className="h-3 w-3" />} Upgrade to Team ({formatPrice(PLAN_PRICING.team[billingCycle === "annual" ? "yearly" : "monthly"], currency, exchangeRate)}/mo)
                  </Button>
                )}
                {currentTier === "team" && (
                  <Button variant="outline" size="sm" onClick={() => handlePlanChange("pro", "Downgrade")} disabled={isChangePlanLoading} className="gap-2">
                    {isChangePlanLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowUp className="h-3 w-3 rotate-180" />} Downgrade to Pro
                  </Button>
                )}

                {!willCancel && (
                  <Button variant="ghost" size="sm" onClick={handleCancel} disabled={isCancelLoading} className="gap-2 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20">
                    {isCancelLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />} Cancel
                  </Button>
                )}
              </>
            )}
            {isPaused && (
              <Button size="sm" onClick={handleResume} disabled={isResumeLoading} className="gap-2">
                {isResumeLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />} Resume Subscription
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => navigate("/app")} className="gap-2 ml-auto">
              <Settings className="h-3 w-3" /> Back to App
            </Button>
          </CardFooter>
        </Card>

        {isActive && (
          <p className="text-center text-xs text-muted-foreground mt-4">
            Changing plans takes effect immediately. Prorated charges or credits will be applied to your next invoice.
          </p>
        )}
      </section>

      {/* Confirmation AlertDialog */}
      <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep subscription</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={async () => {
                await confirmAction?.onConfirm();
                setConfirmAction(null);
              }}
            >
              {confirmAction?.type === "cancel" ? "Cancel subscription" : "Pause subscription"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
