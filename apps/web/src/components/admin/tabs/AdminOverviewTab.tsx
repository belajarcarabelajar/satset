/**
 * @file AdminOverviewTab.tsx
 * @description Admin dashboard overview tab that displays high-level subscription
 * statistics fetched from the Creem Admin API (`get_stats`).
 *
 * Key exports:
 * - `AdminOverviewTab` — stat card grid component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 */

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";

/** Props for admin tabs that refresh on demand. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin overview tab that renders subscription statistics as a card grid.
 *
 * Statistics displayed: Total, Active, Trialing, Paused, Canceled, Past Due.
 * Values show `"—"` while the initial fetch is in progress.
 *
 * @param props - See {@link Props}.
 */
export function AdminOverviewTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const [stats, setStats] = useState<Record<string, number> | null>(null);

    const fetchStats = useCallback(async () => {
        try {
            const data = await callAdmin("get_stats");
            setStats(data.stats);
        } catch { /* noop */ }
    }, [callAdmin]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount/refresh
        fetchStats();
    }, [fetchStats, refreshTrigger]);

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
                { label: "Total", value: stats?.total, color: "text-gray-900 dark:text-white" },
                { label: "Active", value: stats?.active, color: "text-green-600" },
                { label: "Trialing", value: stats?.trialing, color: "text-blue-600" },
                { label: "Paused", value: stats?.paused, color: "text-purple-600" },
                { label: "Canceled", value: stats?.canceled, color: "text-red-600" },
                { label: "Past Due", value: stats?.past_due, color: "text-yellow-600" },
            ].map((s) => (
                <Card key={s.label}>
                    <CardContent className="pt-5 pb-4 text-center">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">
                            {s.label}
                        </p>
                        <p className={`text-3xl font-bold mt-1 ${s.color}`}>
                            {stats != null ? s.value : "—"}
                        </p>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
