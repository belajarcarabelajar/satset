/**
 * @file PricingData.ts
 * @description Central data store for all pricing-related constants and types
 * used across the pricing UI (`PricingCard`, `ComparisonTable`, `FAQSection`, etc.).
 *
 * Exports:
 * - {@link BillingCycle} / {@link Currency} – union type aliases
 * - {@link TrialConfig} / {@link PricingTier} – tier shape types
 * - {@link CURRENCY_RATES} – static exchange rate map
 * - {@link formatPrice} – price formatting utility
 * - {@link PRICING_TIERS} – canonical list of Free / Pro / Team tiers
 * - {@link FAQ_CATEGORIES} – FAQ data for {@link FAQSection}
 * - {@link FEATURE_SECTIONS} – feature matrix for {@link ComparisonTable}
 *
 * @module components/pricing
 */


import { Share2, Sparkles, Users } from "lucide-react";
import { securityClaims } from "@/content/securityClaims";

/** Billing period selected by the user. */
export type BillingCycle = "monthly" | "annual";
/** Display currency selected by the user. */
export type Currency = "USD" | "IDR";

/** Configuration for a free-trial period on a pricing tier. */
export interface TrialConfig {
    /** Duration of the trial in days. */
    days: number;
    /** Whether a credit card is required to start the trial. */
    requireCard: boolean;
}

/** Full definition of a single pricing tier shown in {@link PricingCard}. */
export interface PricingTier {
    name: string;
    price: { monthly: number; annual: number };
    description: string;
    icon: LucideIcon;
    iconColor: string;
    cta: string;
    ctaVariant: "default" | "outline";
    ctaLink: string;
    popular: boolean;
    trial: TrialConfig | null;
    priceSuffix?: string;
    features: string[];
}

/**
 * Static exchange-rate multipliers used when converting USD prices to other
 * currencies. `USD` is always `1`.
 */
export const CURRENCY_RATES: Record<Currency, number> = {
    USD: 1,
    IDR: 16000,
};

/**
 * Formats a USD price for display in the given currency.
 *
 * IDR prices are rounded up to the nearest 10,000 and reduced by 1,000 for
 * psychological pricing (e.g. $8 at 16,000 IDR/USD → Rp 129,000).
 *
 * @param price - Base price in USD.
 * @param currency - Target display currency.
 * @param exchangeRate - Optional override for the IDR exchange rate.
 * @returns Formatted price string including currency symbol.
 */
export const formatPrice = (price: number, currency: Currency, exchangeRate?: number): string => {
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
 * Canonical list of pricing tiers shown on the pricing page.
 * Each entry conforms to the {@link PricingTier} interface.
 */
export const PRICING_TIERS: PricingTier[] = [
    {
        name: "Free",
        price: {
            monthly: 0,
            annual: 0,
        },
        description:
            "Create up to 50 notes for free — forever. No credit card, no catch.",
        icon: Share2,
        iconColor: "text-blue-600",
        cta: "Start for Free",
        ctaVariant: "outline",
        ctaLink: "/auth",
        popular: false,
        trial: null,
        features: [
            "50 notes limit",
            "AI Title & Label (10/day)",
            "AI Summarizer (10/mo)",
            "Image OCR (10/mo)",
            "Basic Export (txt)",
        ],
    },
    {
        name: "Pro",
        price: {
            monthly: 8,
            annual: 6,
        },
        description:
            "Unlimited notes with powerful AI: auto-titles, summaries, and Obsidian Sync.",
        icon: Sparkles,
        iconColor: "text-amber-500",
        cta: "Start 14-Day Free Trial",
        ctaVariant: "default",
        ctaLink: "/auth",
        popular: true,
        trial: {
            days: 14,
            requireCard: false,
        },
        features: [
            "Unlimited notes",
            "Unlimited AI Title & Label",
            "AI Summarizer (100/mo)",
            "AI Writing Assistant (100/mo)",
            "Obsidian Sync",
            "Telegram Auto-Title & Label",
        ],
    },
    {
        name: "Team",
        price: {
            monthly: 10,
            annual: 8,
        },
        priceSuffix: "/user/mo",
        description:
            "All Pro features for your whole team — with shared notebooks and admin oversight.",
        icon: Users,
        iconColor: "text-purple-600",
        cta: "Contact Sales",
        ctaVariant: "outline",
        ctaLink: "/help",
        popular: false,
        trial: null,
        features: [
            "Everything in Pro",
            "Shared Notebooks",
            "Team Dashboard & Analytics",
            "Admin Controls & Permissions",
            "Priority Support",
        ],
    },
];

/** A single FAQ question/answer pair. */
export interface FAQItem {
    q: string;
    a: string;
}

/** A group of FAQ items under a shared category heading. */
export interface FAQCategory {
    title: string;
    items: FAQItem[];
}

/** Grouped FAQ data consumed by {@link FAQSection}. */
export const FAQ_CATEGORIES: FAQCategory[] = [
    {
        title: "General & Billing",
        items: [
            {
                q: "Is the Free plan really *free forever?",
                a: "Yes. The Free plan has no *time limit. You can use up to 50 notes with limited AI features without entering a credit card.",
            },
            {
                q: "How does the 14-day Pro free trial work?",
                a: "When you sign up, you can activate a 14-day Pro trial with full access to all Pro features — no credit card required. After the trial ends, you'll be moved to the Free plan unless you choose to subscribe.",
            },
            {
                q: "How does the Annual plan work?",
                a: "When you choose Annual billing, you pay for 12 months upfront but save ~20-25% compared to monthly billing. For example, Pro is $6/month (billed $72 yearly) instead of $8/month.",
            },
            {
                q: "Can I cancel anytime?",
                a: "Yes, you can cancel your subscription at any time. Your access will remain active until the end of your current billing period.",
            },
            {
                q: "What payment methods do you accept?",
                a: "We accept all major credit cards (Visa, Mastercard, Amex) and PayPal. For Team plans, we also support bank transfers.",
            },
            {
                q: "How do I upgrade to Pro or Team after signing up?",
                a: "After signing in, go to your Profile page and navigate to the Subscription section. From there you can choose your plan and complete the checkout process.",
            },
        ],
    },
    {
        title: "Features & Limits",
        items: [
            {
                q: "What happens when my Pro trial ends?",
                a: "After the 14-day trial, your account reverts to the Free plan (50 notes, limited AI). All your notes are preserved — you just won't be able to create new ones beyond the limit until you subscribe.",
            },
            {
                q: "What happens if I hit the note limit on Free?",
                a: "You won’t be able to create new notes, but you can still read, edit, and export your existing notes. Upgrade to Pro for unlimited storage.",
            },
            {
                q: "Does Obsidian Sync work both ways?",
                a: "Yes! Changes made in Satset sync to your local Obsidian vault (via plugin/API), and vice versa. It's a seamless 2-way sync available on Pro and Team plans.",
            },
            {
                q: "What about Voice Transcription?",
                a: "Voice Transcription is currently in beta and available on a limited basis. Free users can transcribe up to 5 minutes, while Pro users get 100 min/mo. We're actively improving accuracy and expanding language support.",
            },
            {
                q: "Is my data secure?",
                a: securityClaims.pricingFaqAnswer,
            },
            {
                q: "Do you offer student discounts?",
                a: "Yes! Students with a valid .edu or .ac.id email address can get 30% off the Pro annual plan. Contact our support team to apply.",
            },
        ],
    },
];

/** A single feature row in the comparison matrix with per-tier availability. */
export interface FeatureRow {
    feature: string;
    free: boolean | string;
    pro: boolean | string;
    team: boolean | string;
}

/** A group of feature rows under a shared category heading for the comparison table. */
export interface FeatureSection {
    category: string;
    features: FeatureRow[];
}

/** Feature matrix data consumed by {@link ComparisonTable}. */
export const FEATURE_SECTIONS: FeatureSection[] = [
    {
        category: "Core & Editor",
        features: [
            { feature: "Note Limit", free: "50 notes", pro: "Unlimited", team: "Unlimited" },
            { feature: "Rich Text + Markdown", free: true, pro: true, team: true },
            { feature: "Floating Link Bubble", free: true, pro: true, team: true },
            { feature: "Omnibar (Ctrl+K)", free: true, pro: true, team: true },
            { feature: "Export Notes", free: "Single (txt)", pro: "Bulk (txt/md/pdf)", team: "Bulk (txt/md/pdf)" },
        ],
    },
    {
        category: "AI & Automation",
        features: [
            { feature: "AI Title Generator", free: "10/day", pro: "Unlimited", team: "Unlimited" },
            { feature: "AI Auto-Labeling", free: "10/day", pro: "Unlimited", team: "Unlimited" },
            { feature: "AI Summarizer", free: "10/mo", pro: "100/mo", team: "1,000/mo" },
            { feature: "AI Writing Assistant", free: "10/mo", pro: "100/mo", team: "1,000/mo" },
        ],
    },
    {
        category: "Advanced Features",
        features: [
            { feature: "Image OCR (Text from Image)", free: "10/mo", pro: "100/mo", team: "1,000/mo" },
            { feature: "PDF/Doc Import", free: false, pro: true, team: true },
            { feature: "Voice Transcription (Beta)", free: "Limit 5 min", pro: "100 min/mo", team: "1,000 min/mo" },
            { feature: "Obsidian Sync", free: false, pro: true, team: true },
        ],
    },
    {
        category: "Collaboration & Security",
        features: [
            { feature: "End-to-End Encryption", free: true, pro: true, team: "Personal notes only" },
            { feature: "Offline Mode (PWA)", free: true, pro: true, team: true },
            { feature: "Shared Notebooks", free: false, pro: false, team: true },
            { feature: "Team Admin Dashboard", free: false, pro: false, team: true },
            { feature: "Priority Support", free: false, pro: true, team: true },
        ],
    },
];
