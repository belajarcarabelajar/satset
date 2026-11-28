/**
 * @file AdminHelpers.tsx
 * @description Shared presentational helpers used across the admin dashboard tabs.
 * Keeps formatting logic DRY and co-located so all tabs render consistently.
 *
 * Key exports:
 * - `StatusBadge` — colour-coded badge for subscription / transaction statuses
 * - `formatDate` — formats an ISO date string for the Indonesian locale (`id-ID`)
 * - `truncateId` — truncates long IDs with an ellipsis for table display
 *
 * Related modules:
 * - `src/components/admin/tabs/` — all tab components import these helpers
 */

/* eslint-disable react-refresh/only-export-components */
import { Badge } from "@/components/ui/badge";

/**
 * Colour-coded status badge for subscription and transaction statuses.
 *
 * Known status colours: `active` (green), `trialing` (blue), `paused` (purple),
 * `canceled` (red), `past_due` (yellow), `succeeded` (green), `pending` (yellow),
 * `failed` (red).  Unknown statuses fall back to a neutral grey.
 *
 * @param status - Raw status string from the Creem API.
 */
export function StatusBadge({ status }: { status: string }) {
    const colors: Record<string, string> = {
        active: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
        trialing: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
        paused: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
        canceled: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
        past_due: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
        succeeded: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
        pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
        failed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    };
    return (
        <Badge className={colors[status] || "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}>
            {status}
        </Badge>
    );
}

/**
 * Formats an ISO 8601 date string using the Indonesian (`id-ID`) locale.
 *
 * @param d - ISO date string or `null`.
 * @returns Formatted date such as `"12 Jan 2025"`, or `"—"` when `d` is falsy.
 */
export function formatDate(d: string | null) {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

/**
 * Truncates a long ID string to `len` characters and appends `…`.
 *
 * @param id  - The ID string to truncate.
 * @param len - Maximum character count before truncation (default `16`).
 * @returns Truncated ID, the full ID if it fits, or `"—"` when `id` is falsy.
 */
export function truncateId(id: string | null, len = 16) {
    if (!id) return "—";
    return id.length > len ? `${id.slice(0, len)}…` : id;
}
