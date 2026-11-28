/**
 * @file ComparisonTable.tsx
 * @description Feature comparison table across Free, Pro, and Team pricing tiers.
 * Reads feature data from {@link FEATURE_SECTIONS} in `PricingData.ts` and
 * renders a horizontally-scrollable sticky-header table. Boolean feature values
 * are rendered as check/cross icons; string values are rendered as plain text.
 *
 * Exported: {@link ComparisonTable}
 *
 * @module components/pricing
 */

import { Check, X } from "lucide-react";
import { Fragment } from "react";
import { FEATURE_SECTIONS } from "./PricingData";

/** A feature value can be a boolean (renders icon) or a descriptive string. */
type FeatureValue = boolean | string;

/**
 * Renders a `FeatureValue` as a check icon, cross icon, or text string.
 *
 * @param value - The feature availability value to render.
 */
const renderValue = (value: FeatureValue) => {
    if (value === true) {
        return <Check className="h-4 w-4 sm:h-5 sm:w-5 text-green-500 mx-auto" />;
    }
    if (value === false) {
        return <X className="h-4 w-4 sm:h-5 sm:w-5 text-gray-300 dark:text-gray-600 mx-auto" />;
    }
    return (
        <span className="text-[11px] leading-tight sm:text-sm font-medium text-gray-700 dark:text-gray-300">
            {value}
        </span>
    );
};

/**
 * Feature comparison table rendered on the pricing page.
 *
 * Groups features into sections sourced from {@link FEATURE_SECTIONS}.
 * On mobile the table is horizontally scrollable; the feature-name column
 * is sticky to remain visible while scrolling.
 */
export const ComparisonTable = () => {
    return (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 mt-20 relative">
            <h3 className="text-2xl sm:text-3xl font-bold text-center text-gray-900 dark:text-white mb-10">
                Compare Features
            </h3>

            <div className="overflow-x-auto relative">
                <table className="w-full border-collapse text-left">
                    <thead className="bg-white dark:bg-gray-900 sticky top-0 z-10 shadow-xs">
                        <tr className="border-b-2 border-gray-200 dark:border-gray-700">
                            <th className="py-3 sm:py-4 px-2 sm:px-4 text-[11px] sm:text-sm font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-900 z-20 sticky left-0">
                                Features
                            </th>
                            <th className="text-center py-3 sm:py-4 px-1 sm:px-4 text-[11px] sm:text-sm font-semibold text-gray-700 dark:text-gray-300 w-[72px] sm:w-1/5 bg-white dark:bg-gray-900">
                                Free
                            </th>
                            <th className="text-center py-3 sm:py-4 px-1 sm:px-4 text-[11px] sm:text-sm font-semibold text-blue-600 dark:text-blue-400 w-[72px] sm:w-1/5 bg-blue-50/40 sm:bg-white dark:bg-blue-900/10 dark:sm:bg-gray-900">
                                Pro
                            </th>
                            <th className="text-center py-3 sm:py-4 px-1 sm:px-4 text-[11px] sm:text-sm font-semibold text-purple-600 dark:text-purple-400 w-[72px] sm:w-1/5 bg-white dark:bg-gray-900">
                                Team
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {FEATURE_SECTIONS.map((section) => (
                            <Fragment key={`cat-${section.category}`}>
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="pt-6 sm:pt-8 pb-2 sm:pb-3 px-2 sm:px-4 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 bg-gray-50/50 dark:bg-gray-800/50"
                                    >
                                        {section.category}
                                    </td>
                                </tr>
                                {section.features.map((row) => (
                                    <tr
                                        key={row.feature}
                                        className="border-b border-gray-100 dark:border-gray-800 hover:bg-white/60 dark:hover:bg-gray-800/40 transition-colors group"
                                    >
                                        <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm text-gray-700 dark:text-gray-300 sticky left-0 bg-white/95 dark:bg-gray-900/95 group-hover:bg-gray-50 dark:group-hover:bg-gray-800 transition-colors shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] dark:shadow-none">
                                            {row.feature}
                                        </td>
                                        <td className="py-2.5 sm:py-3 px-1 sm:px-4 text-center">
                                            {renderValue(row.free)}
                                        </td>
                                        <td className="py-2.5 sm:py-3 px-1 sm:px-4 text-center bg-blue-50/20 sm:bg-transparent dark:bg-blue-900/5 dark:sm:bg-transparent">
                                            {renderValue(row.pro)}
                                        </td>
                                        <td className="py-2.5 sm:py-3 px-1 sm:px-4 text-center">
                                            {renderValue(row.team)}
                                        </td>
                                    </tr>
                                ))}
                            </Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
};
