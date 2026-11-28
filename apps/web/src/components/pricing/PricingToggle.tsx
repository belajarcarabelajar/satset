/**
 * @file PricingToggle.tsx
 * @description Billing cycle (Monthly / Annual) and currency (USD / IDR) toggle
 * controls rendered above the pricing cards. Each toggle is an inline pill
 * group implemented with plain `<button>` elements.
 *
 * Exported: {@link PricingToggle}
 *
 * @module components/pricing
 */

import type { BillingCycle, Currency } from "./PricingData";

/** Props for the {@link PricingToggle} component. */
interface PricingToggleProps {
    /** Currently selected billing cycle. */
    billingCycle: BillingCycle;
    /** Setter for the billing cycle (lifted state from parent). */
    setBillingCycle: (cycle: BillingCycle) => void;
    /** Currently selected display currency. */
    currency: Currency;
    /** Setter for the display currency (lifted state from parent). */
    setCurrency: (currency: Currency) => void;
}

/**
 * Inline toggle controls for billing cycle and display currency.
 *
 * Renders two pill-group toggle groups side-by-side (stacked on small screens).
 * The active option in each group receives a white/dark pill background.
 *
 * @param props - {@link PricingToggleProps}
 */
export const PricingToggle = ({
    billingCycle,
    setBillingCycle,
    currency,
    setCurrency,
}: PricingToggleProps) => {
    return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-8">
            {/* Billing Cycle Toggle */}
            <div className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 p-1">
                <button
                    type="button"
                    onClick={() => setBillingCycle("monthly")}
                    className={`px-4 py-2 text-sm font-medium rounded-full transition-all ${
                        billingCycle === "monthly"
                            ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                            : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                    }`}
                >
                    Monthly
                </button>
                <button
                    type="button"
                    onClick={() => setBillingCycle("annual")}
                    className={`px-4 py-2 text-sm font-medium rounded-full transition-all flex items-center gap-1.5 ${
                        billingCycle === "annual"
                            ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                            : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                    }`}
                >
                    Annual
                    <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-1.5 py-0.5 rounded-full font-semibold">
                        Save ~20%
                    </span>
                </button>
            </div>

            {/* Currency Toggle */}
            <div className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 p-1">
                <button
                    type="button"
                    onClick={() => setCurrency("USD")}
                    className={`px-4 py-2 text-sm font-medium rounded-full transition-all ${
                        currency === "USD"
                            ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                            : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                    }`}
                >
                    USD ($)
                </button>
                <button
                    type="button"
                    onClick={() => setCurrency("IDR")}
                    className={`px-4 py-2 text-sm font-medium rounded-full transition-all ${
                        currency === "IDR"
                            ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                            : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                    }`}
                >
                    IDR (Rp)
                </button>
            </div>
        </div>
    );
};
