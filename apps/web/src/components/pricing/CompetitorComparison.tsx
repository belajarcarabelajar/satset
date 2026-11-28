/**
 * @file CompetitorComparison.tsx
 * @description Side-by-side comparison of Satset against major competitors
 * (Notion, Obsidian, Google Keep). On desktop a full 5-column table is shown;
 * on mobile a tab-based segmented control lets users compare Satset against
 * one competitor at a time.
 *
 * All comparison data is defined inline in `COMPETITORS`.
 *
 * Exported: {@link CompetitorComparison}
 *
 * @module components/pricing
 */

import { Check, X } from "lucide-react";
import { Fragment, useState } from "react";

/** A competitor feature value – boolean or descriptive string. */
type CompValue = boolean | string;
/** Keys identifying each supported competitor. */
type CompetitorKey = "notion" | "obsidian" | "googleKeep";

/** A single feature row comparing Satset against competitors. */
interface CompetitorFeature {
    feature: string;
    satset: CompValue;
    notion: CompValue;
    obsidian: CompValue;
    googleKeep: CompValue;
}

/** A group of related feature rows under a shared category heading. */
interface CompetitorSection {
    category: string;
    features: CompetitorFeature[];
}

const COMPETITORS: CompetitorSection[] = [
    {
        category: "Affordable for Students & Learners",
        features: [
            {
                feature: "Start free, no credit card",
                satset: "50 notes",
                notion: "Limited blocks",
                obsidian: "Unlimited (local)",
                googleKeep: "Unlimited",
            },
            {
                feature: "Upgrade without breaking the bank",
                satset: "$6/mo",
                notion: "$10/mo",
                obsidian: "$8/mo (Sync only)",
                googleKeep: "Free only",
            },
            {
                feature: "Student-friendly pricing",
                satset: "30% off",
                notion: "Free for .edu",
                obsidian: "40% off",
                googleKeep: "N/A",
            },
            {
                feature: "Try Pro risk-free",
                satset: "14 days, no card",
                notion: false,
                obsidian: false,
                googleKeep: "N/A",
            },
        ],
    },
    {
        category: "Save Hours with Built-in AI",
        features: [
            {
                feature: "Summarize long notes instantly",
                satset: true,
                notion: true,
                obsidian: false,
                googleKeep: false,
            },
            {
                feature: "Auto-organize with smart labels",
                satset: true,
                notion: false,
                obsidian: false,
                googleKeep: false,
            },
            {
                feature: "Generate titles automatically",
                satset: true,
                notion: true,
                obsidian: false,
                googleKeep: false,
            },
            {
                feature: "AI writing help when you're stuck",
                satset: true,
                notion: true,
                obsidian: "Plugin",
                googleKeep: false,
            },
            {
                feature: "Extract text from images (OCR)",
                satset: true,
                notion: false,
                obsidian: "Plugin",
                googleKeep: true,
            },
        ],
    },
    {
        category: "Write & Edit with Ease",
        features: [
            {
                feature: "Rich text + Markdown in one editor",
                satset: true,
                notion: "Block-based",
                obsidian: "Markdown only",
                googleKeep: false,
            },
            {
                feature: "Find anything instantly (Ctrl+K)",
                satset: true,
                notion: true,
                obsidian: true,
                googleKeep: "Basic search",
            },
            {
                feature: "Navigate links without leaving your note",
                satset: true,
                notion: true,
                obsidian: true,
                googleKeep: false,
            },
            {
                feature: "Keyboard shortcuts for power users",
                satset: true,
                notion: true,
                obsidian: true,
                googleKeep: "Limited",
            },
        ],
    },
    {
        category: "Your Privacy, Your Control",
        features: [
            {
                feature: "Notes encrypted — only you can read them",
                satset: true,
                notion: false,
                obsidian: true,
                googleKeep: false,
            },
            {
                feature: "Works fully offline, no internet needed",
                satset: true,
                notion: "Limited",
                obsidian: true,
                googleKeep: true,
            },
            {
                feature: "Export & own your data anytime",
                satset: "txt/md/pdf",
                notion: "Markdown/CSV",
                obsidian: "Local files",
                googleKeep: "Google Takeout",
            },
        ],
    },
    {
        category: "Fits the Way You Work",
        features: [
            {
                feature: "Bridge web & desktop with Obsidian Sync",
                satset: true,
                notion: false,
                obsidian: true,
                googleKeep: false,
            },
            {
                feature: "Capture voice notes on the go",
                satset: "Beta",
                notion: false,
                obsidian: "Plugin",
                googleKeep: true,
            },
            {
                feature: "Import PDFs & documents directly",
                satset: true,
                notion: true,
                obsidian: "Plugin",
                googleKeep: false,
            },
            {
                feature: "Install as app on any device (PWA)",
                satset: true,
                notion: "Native apps",
                obsidian: "Native apps",
                googleKeep: "Mobile app",
            },
        ],
    },
    {
        category: "Collaborate & Get Support",
        features: [
            {
                feature: "Share notebooks with your team",
                satset: "Team plan",
                notion: true,
                obsidian: false,
                googleKeep: "Basic sharing",
            },
            {
                feature: "Admin dashboard for team oversight",
                satset: "Team plan",
                notion: true,
                obsidian: false,
                googleKeep: false,
            },
            {
                feature: "Beginner-friendly onboarding guide",
                satset: true,
                notion: true,
                obsidian: "Community docs",
                googleKeep: false,
            },
            {
                feature: "Active community forum",
                satset: true,
                notion: true,
                obsidian: true,
                googleKeep: false,
            },
        ],
    },
];

const COMPETITOR_NAMES: Record<CompetitorKey, string> = {
    notion: "Notion",
    obsidian: "Obsidian",
    googleKeep: "Google Keep",
};

const TAB_LABELS: Record<CompetitorKey, string> = {
    notion: "vs Notion",
    obsidian: "vs Obsidian",
    googleKeep: "vs Keep",
};

const COMPETITOR_KEYS: CompetitorKey[] = ["notion", "obsidian", "googleKeep"];

/** Renders a `CompValue` as a check icon, cross icon, or plain text. */
const renderCompValue = (value: CompValue) => {
    if (value === true)
        return <Check className="h-4 w-4 text-green-500 mx-auto" />;
    if (value === false)
        return <X className="h-4 w-4 text-gray-300 dark:text-gray-600 mx-auto" />;
    return (
        <span className="text-[11px] leading-tight sm:text-xs font-medium text-gray-600 dark:text-gray-400">
            {value}
        </span>
    );
};

/**
 * Renders a competitor comparison section on the pricing page.
 *
 * - Desktop: full 5-column table (Satset + 3 competitors).
 * - Mobile: segmented control + 3-column table (Satset vs. selected competitor).
 *
 * State: `activeTab` tracks the currently selected competitor on mobile.
 */
export const CompetitorComparison = () => {
    const [activeTab, setActiveTab] = useState<CompetitorKey>("notion");

    return (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 mt-10">
            <h3 className="text-2xl sm:text-3xl font-bold text-center text-gray-900 dark:text-white mb-3">
                Why Satset?
            </h3>
            <p className="text-center text-gray-500 dark:text-gray-400 mb-10 max-w-xl mx-auto">
                See why learners choose Satset over the alternatives.
            </p>

            {/* Desktop: Full 5-column table */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                    <thead className="bg-white dark:bg-gray-900 sticky top-0 z-10">
                        <tr className="border-b-2 border-gray-200 dark:border-gray-700">
                            <th className="py-3 px-4 text-sm font-semibold text-gray-500 dark:text-gray-400 w-1/5 min-w-[220px] bg-white dark:bg-gray-900 sticky left-0 z-20">
                                Benefit
                            </th>
                            <th className="text-center py-3 px-4 text-sm font-bold text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-900/10">
                                Satset
                            </th>
                            <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-900">
                                Notion
                            </th>
                            <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-900">
                                Obsidian
                            </th>
                            <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-900">
                                Google Keep
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {COMPETITORS.map((section) => (
                            <Fragment key={section.category}>
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="pt-6 pb-2 px-4 text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500"
                                    >
                                        {section.category}
                                    </td>
                                </tr>
                                {section.features.map((row) => (
                                    <tr
                                        key={row.feature}
                                        className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50/50 dark:hover:bg-gray-800/40 transition-colors"
                                    >
                                        <td className="py-2.5 px-4 text-sm text-gray-700 dark:text-gray-300 sticky left-0 bg-white/95 dark:bg-gray-900/95">
                                            {row.feature}
                                        </td>
                                        <td className="py-2.5 px-4 text-center bg-blue-50/30 dark:bg-blue-900/5">
                                            {renderCompValue(row.satset)}
                                        </td>
                                        <td className="py-2.5 px-4 text-center">
                                            {renderCompValue(row.notion)}
                                        </td>
                                        <td className="py-2.5 px-4 text-center">
                                            {renderCompValue(row.obsidian)}
                                        </td>
                                        <td className="py-2.5 px-4 text-center">
                                            {renderCompValue(row.googleKeep)}
                                        </td>
                                    </tr>
                                ))}
                            </Fragment>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Mobile: Tab-based comparison (Satset vs one competitor at a time) */}
            <div className="md:hidden">
                {/* Segmented control */}
                <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-1 mb-6">
                    {COMPETITOR_KEYS.map((key) => (
                        <button
                            key={key}
                            onClick={() => setActiveTab(key)}
                            className={`flex-1 py-2 text-xs font-medium rounded-md transition-all ${
                                activeTab === key
                                    ? "bg-white dark:bg-gray-700 shadow-xs text-gray-900 dark:text-white"
                                    : "text-gray-500 dark:text-gray-400"
                            }`}
                        >
                            {TAB_LABELS[key]}
                        </button>
                    ))}
                </div>

                {/* 3-column comparison table */}
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b-2 border-gray-200 dark:border-gray-700">
                                <th className="py-3 px-2 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                                    Benefit
                                </th>
                                <th className="text-center py-3 px-2 text-[11px] font-bold text-blue-600 dark:text-blue-400 w-[80px] bg-blue-50/40 dark:bg-blue-900/10">
                                    Satset
                                </th>
                                <th className="text-center py-3 px-2 text-[11px] font-semibold text-gray-700 dark:text-gray-300 w-[80px]">
                                    {COMPETITOR_NAMES[activeTab]}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {COMPETITORS.map((section) => (
                                <Fragment key={`m-${section.category}`}>
                                    <tr>
                                        <td
                                            colSpan={3}
                                            className="pt-5 pb-2 px-2 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500"
                                        >
                                            {section.category}
                                        </td>
                                    </tr>
                                    {section.features.map((row) => (
                                        <tr
                                            key={`m-${row.feature}`}
                                            className="border-b border-gray-100 dark:border-gray-800"
                                        >
                                            <td className="py-2.5 px-2 text-xs text-gray-700 dark:text-gray-300">
                                                {row.feature}
                                            </td>
                                            <td className="py-2.5 px-2 text-center bg-blue-50/20 dark:bg-blue-900/5">
                                                {renderCompValue(row.satset)}
                                            </td>
                                            <td className="py-2.5 px-2 text-center">
                                                {renderCompValue(row[activeTab])}
                                            </td>
                                        </tr>
                                    ))}
                                </Fragment>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <p className="text-center text-xs text-gray-400 dark:text-gray-500 mt-4">
                Comparison based on publicly available information as of 2026.
                Features and pricing may change.
            </p>
        </section>
    );
};
