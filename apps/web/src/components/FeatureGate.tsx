/**
 * @file FeatureGate.tsx
 * @description Subscription-aware feature gate that conditionally renders its
 * children only when the current user's plan includes the requested feature.
 * Falls back to a lock-icon upgrade prompt or a custom fallback element.
 *
 * Key exports:
 * - `FeatureGate` — wrapper component used throughout the app to guard Pro/Team features
 *
 * Related modules:
 * - `@/hooks/useSubscription` — provides `canUseFeature()` and `isLoading`
 * - `/pricing` route — destination of the "Lihat Pricing" upgrade CTA
 */

import { useSubscription } from "@/hooks/useSubscription";
import { Lock } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";

/** Props for {@link FeatureGate}. */
interface FeatureGateProps {
  /** Feature identifier checked against the active subscription plan. */
  feature: string;
  /** Content rendered when the feature is available. */
  children: React.ReactNode;
  /** Custom element rendered instead of the default upgrade prompt when the
   *  feature is unavailable.  Takes precedence over `showUpgradePrompt`. */
  fallback?: React.ReactNode;
  /** When `true` (default), renders a lock icon + upgrade button if the feature
   *  is unavailable and no `fallback` is provided. */
  showUpgradePrompt?: boolean;
}

/**
 * Subscription-aware gate that shows its `children` only when the active plan
 * includes the requested `feature`.
 *
 * Rendering logic:
 * 1. While subscription data is loading → renders `null` (avoids flash of content).
 * 2. Feature available → renders `children`.
 * 3. `fallback` provided → renders `fallback`.
 * 4. `showUpgradePrompt` (default `true`) → renders lock icon + "Lihat Pricing" button.
 * 5. `showUpgradePrompt` is `false` → renders `null`.
 *
 * @param props - See {@link FeatureGateProps}.
 */
export function FeatureGate({
  feature,
  children,
  fallback,
  showUpgradePrompt = true,
}: FeatureGateProps) {
  const { canUseFeature, isLoading } = useSubscription();
  const navigate = useNavigate();

  if (isLoading) return null;

  if (canUseFeature(feature)) {
    return <>{children}</>;
  }

  if (fallback) return <>{fallback}</>;

  if (!showUpgradePrompt) return null;

  return (
    <div className="flex flex-col items-center gap-3 p-6 rounded-lg border border-dashed border-muted-foreground/30 bg-muted/20">
      <Lock className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground text-center">
        Fitur ini memerlukan paket Pro atau lebih tinggi
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => navigate("/pricing")}
      >
        Lihat Pricing
      </Button>
    </div>
  );
}
