/**
 * @file PricingCard.tsx
 * @description Individual pricing tier card used on the pricing / subscription pages.
 * Adapts its call-to-action button based on the current user's subscription state:
 * - Guest users see a "Start Free Trial" / "Subscribe" link.
 * - Active subscribers see "Current Plan", "Upgrade", or "Manage Subscription".
 * - Prices are formatted for USD or IDR using a configurable exchange rate.
 *
 * Exported: {@link PricingCard}
 *
 * @module components/pricing
 */

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Crown, Gift, Loader2, ArrowUp, Zap } from "lucide-react";
import { Link } from "react-router";
import { useState } from "react";
import type { BillingCycle, Currency, PricingTier } from "./PricingData";
import { CURRENCY_RATES } from "./PricingData";
import type { PlanTier } from "@/hooks/useSubscription";

/** Props for the {@link PricingCard} component. */
interface PricingCardProps {
    /** Tier definition from {@link PRICING_TIERS}. */
    tier: PricingTier;
    /** Whether monthly or annual pricing is shown. */
    billingCycle: BillingCycle;
    /** Display currency (USD or IDR). */
    currency: Currency;
    // Subscription-aware props (optional — backward compatible)
    /** Whether the current user is authenticated. */
    isLoggedIn?: boolean;
    /** The user's current subscription tier. */
    currentTier?: PlanTier;
    /** Whether the user has an active (non-canceled, non-trial-expired) subscription. */
    isSubscriptionActive?: boolean;
    /** Called when the user clicks Subscribe on a paid tier. */
    onSubscribe?: (tierKey: string, units?: number) => void;
    /** Called when an active subscriber upgrades or changes plan. */
    onChangePlan?: (tierKey: string, units?: number) => void;
    /** Tier key currently in a loading state (shows spinner on that card's CTA). */
    loadingTier?: string | null;
    /** Tier key currently being upgraded (shows spinner on that card's CTA). */
    upgradingTier?: string | null;
    /** Dynamic exchange rate for currency conversion. Falls back to hardcoded IDR rate. */
    exchangeRate?: number;
    /** Whether the user has used their one-time free trial (or had any past subscription). */
    hasUsedTrial?: boolean;
}

/**
 * Formats a USD price into the selected display currency.
 *
 * For IDR, applies psychological pricing: rounds up to the nearest 10,000
 * then subtracts 1,000 (e.g. $8 → Rp 129,000).
 *
 * @param price - The base price in USD.
 * @param currency - Target display currency.
 * @param exchangeRate - Optional dynamic exchange rate; falls back to {@link CURRENCY_RATES}.
 * @returns Formatted price string including the currency symbol.
 */
const formatPrice = (price: number, currency: Currency, exchangeRate?: number): string => {
    if (currency === "USD") {
        return `$${price}`;
    }

    // Optional early return for free tier
    if (price === 0) return "Rp 0";

    // Use passed rate or fallback to hardcoded
    const rate = exchangeRate || CURRENCY_RATES.IDR;
    const idrPrice = price * rate;

    // Round up to nearest 10,000 and subtract 1,000 for psychological pricing (e.g. 129.000)
    const roundedPrice = Math.max(9000, Math.ceil(idrPrice / 10000) * 10000 - 1000);

    return `Rp ${roundedPrice.toLocaleString("id-ID")}`;
};

/**
 * Maps a tier's display name to its canonical {@link PlanTier} key.
 *
 * @param name - Tier display name (e.g. `"Pro"`).
 * @returns The matching `PlanTier` key, defaulting to `"free"`.
 */
function tierNameToKey(name: string): PlanTier {
    const map: Record<string, PlanTier> = {
        "Free": "free",
        "Pro": "pro",
        "Team": "team",
    };
    return map[name] || "free";
}

/**
 * Individual pricing tier card.
 *
 * Adapts CTA button text and behaviour based on authentication state and the
 * user's current subscription. For the Team tier, an optional seat-count input
 * adjusts the displayed total price dynamically.
 *
 * @param props - {@link PricingCardProps}
 */
export const PricingCard = ({
    tier,
    billingCycle,
    currency,
    isLoggedIn = false,
    currentTier = "free",
    isSubscriptionActive = false,
    onSubscribe,
    onChangePlan,
    loadingTier = null,
    upgradingTier = null,
    exchangeRate,
    hasUsedTrial = false,
}: PricingCardProps) => {
    const [units, setUnits] = useState(1);
    const Icon = tier.icon;
    const price = tier.price[billingCycle];

    // Dynamic Trial Logic: No trial on annual plans, or if user already used a trial
    const tierOffersTrial = tier.trial !== null;
    const hasTrial = tierOffersTrial && !hasUsedTrial && billingCycle !== "annual";

    const cardTierKey = tierNameToKey(tier.name);

    // This specific card's loading state
    const isThisCardLoading = loadingTier === cardTierKey;
    const isThisCardUpgrading = upgradingTier === cardTierKey;
    const isAnyLoading = !!loadingTier || !!upgradingTier;

    // Determine button state based on subscription context
    const isCurrentPlan = isLoggedIn && isSubscriptionActive && currentTier === cardTierKey;
    const canUpgrade = isLoggedIn && isSubscriptionActive && (
        (currentTier === "free" && (cardTierKey === "pro" || cardTierKey === "team")) ||
        (currentTier === "pro" && cardTierKey === "team")
    );
    const isDowngrade = isLoggedIn && isSubscriptionActive && (
        (currentTier === "team" && cardTierKey === "pro") ||
        (currentTier !== "free" && cardTierKey === "free")
    );

    const getSubscribeButtonText = (): string => {
        if (hasTrial && tier.trial !== null) {
            return `Start ${tier.trial.days}-Day Free Trial`;
        }
        return `Subscribe to ${tier.name}`;
    };

    const renderButton = () => {
        if (isLoggedIn && isSubscriptionActive) {
            if (isCurrentPlan) {
                return (
                    <Button variant="outline" className="w-full" disabled>
                        <Check className="h-4 w-4 mr-2" /> Current Plan
                    </Button>
                );
            }
            if (canUpgrade && onChangePlan) {
                return (
                    <div className="flex flex-col gap-3 mt-auto">
                        {cardTierKey === "team" && (
                            <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                    Number of Members
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={units}
                                    onChange={(e) => setUnits(Math.max(1, parseInt(e.target.value) || 1))}
                                    className="w-20 px-2 py-1 text-right border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
                                />
                            </div>
                        )}
                        <Button
                            className={`w-full ${tier.popular ? "bg-blue-600 hover:bg-blue-700 text-white shadow-md" : ""}`}
                            onClick={() => onChangePlan(cardTierKey, cardTierKey === "team" ? units : undefined)}
                            disabled={isAnyLoading}
                        >
                            {isThisCardUpgrading
                                ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                : <ArrowUp className="h-4 w-4 mr-2" />
                            }
                            Upgrade to {tier.name}
                        </Button>
                    </div>
                );
            }
            if (isDowngrade) {
                // Modified: Now clickable and redirects to billing management
                return (
                    <Link to="/app/billing" className="w-full">
                        <Button variant="outline" className="w-full">
                            Manage Subscription
                        </Button>
                    </Link>
                );
            }
        }

        if (isLoggedIn && onSubscribe && cardTierKey !== "free") {
            return (
                <div className="flex flex-col gap-3 mt-auto">
                    {cardTierKey === "team" && (
                        <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Number of Members
                            </label>
                            <input
                                type="number"
                                min="1"
                                max="100"
                                value={units}
                                onChange={(e) => setUnits(Math.max(1, parseInt(e.target.value) || 1))}
                                className="w-20 px-2 py-1 text-right border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
                            />
                        </div>
                    )}
                    <Button
                        variant={tier.ctaVariant}
                        className={`w-full ${tier.popular ? "bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg transition-all" : ""}`}
                        onClick={() => onSubscribe(cardTierKey, cardTierKey === "team" ? units : undefined)}
                        disabled={isAnyLoading}
                    >
                        {isThisCardLoading
                            ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            : hasTrial ? <Gift className="h-4 w-4 mr-2" /> : <Zap className="h-4 w-4 mr-2" />
                        }
                        {getSubscribeButtonText()}
                    </Button>
                </div>
            );
        }

        return (
            <Link to={tier.ctaLink} className="block mt-auto">
                <Button
                    variant={tier.ctaVariant}
                    className={`w-full ${tier.popular ? "bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg transition-all" : ""}`}
                >
                    {tierOffersTrial ? getSubscribeButtonText() : tier.cta}
                </Button>
            </Link>
        );
    };

    return (
        <Card
            className={`relative flex flex-col h-full transition-all duration-200 hover:shadow-lg ${tier.popular
                ? "border-blue-500 dark:border-blue-400 ring-2 ring-blue-500 dark:ring-blue-400 shadow-blue-100 dark:shadow-blue-900/20"
                : "border-gray-200 dark:border-gray-700"
                } ${isCurrentPlan ? "ring-2 ring-green-500 border-green-500" : ""}`}
        >
            {tier.popular && !isCurrentPlan && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 bg-blue-600 text-white text-xs font-semibold px-3 py-1 rounded-full shadow-xs">
                        <Crown className="h-3 w-3" />
                        Most Popular
                    </span>
                </div>
            )}
            {isCurrentPlan && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 bg-green-600 text-white text-xs font-semibold px-3 py-1 rounded-full shadow-xs">
                        <Check className="h-3 w-3" />
                        Your Plan
                    </span>
                </div>
            )}

            <CardHeader className="text-center pb-2">
                <Icon className={`h-10 w-10 mx-auto mb-3 ${tier.iconColor}`} />
                <CardTitle className="text-xl font-bold">{tier.name}</CardTitle>

                {hasTrial && tier.trial !== null && !isCurrentPlan && (
                    <div className="flex justify-center mt-1">
                        <span className="inline-flex items-center gap-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                            <Gift className="h-3 w-3" />
                            {tier.trial.days}-day free trial
                        </span>
                    </div>
                )}

                <div className="mt-3 min-h-16 flex flex-col items-center">
                    <span className="text-4xl font-extrabold text-gray-900 dark:text-white">
                        {formatPrice(price, currency, exchangeRate)}
                    </span>
                    {price > 0 && (
                        <div className="flex flex-col items-center text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {cardTierKey === "team" ? (
                                <span>/seat/month{billingCycle === "annual" ? " (billed yearly)" : ""}</span>
                            ) : (
                                <span>{tier.priceSuffix ?? (billingCycle === "annual" ? "/mo (billed yearly)" : "/month")}</span>
                            )}
                            {cardTierKey === "team" && (
                                <span className="font-medium text-blue-600 dark:text-blue-400 mt-1">
                                    Total: {formatPrice(price * units * (billingCycle === 'annual' ? 12 : 1), currency, exchangeRate)} {billingCycle === 'annual' ? '/year' : '/month'}
                                </span>
                            )}
                        </div>
                    )}
                </div>
                <CardDescription className="mt-2 min-h-12 px-2">
                    {tier.description}
                </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col flex-1">
                <div className="flex-1 mb-6">
                    <ul className="space-y-3">
                        {tier.features.map((feature, index) => (
                            <li key={index} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-300">
                                <Check className="h-5 w-5 text-green-500 shrink-0 mt-0.5" />
                                <span>{feature}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                {renderButton()}

                {hasTrial && tier.trial !== null && !isCurrentPlan && !tier.trial.requireCard && (
                    <p className="text-xs text-center text-green-600 dark:text-green-400 mt-2 font-medium">
                        No credit card required
                    </p>
                )}
                {hasTrial && tier.trial !== null && !isCurrentPlan && tier.trial.requireCard && (
                    <p className="text-xs text-center text-gray-400 mt-2">
                        Credit card required for trial
                    </p>
                )}
            </CardContent>
        </Card>
    );
};
