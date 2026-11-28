/**
 * @file AdminTransactionsTab.tsx
 * @description Admin dashboard tab that lists recent Creem transactions.
 * Fetches up to 50 transactions from the `list_transactions` endpoint and
 * displays them in a table with amount, status, and date columns.
 *
 * Key exports:
 * - `AdminTransactionsTab` — admin tab component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 * - `@/types/admin` — `CreemTransaction` type definition
 * - `@/components/admin/AdminHelpers` — `StatusBadge`, `formatDate`, `truncateId`
 */

import { useState, useEffect, useCallback } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Receipt, Loader2 } from "lucide-react";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { CreemTransaction } from "@/types/admin";
import { StatusBadge, formatDate, truncateId } from "@/components/admin/AdminHelpers";

/** Props for admin tabs that refresh on demand. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin tab that displays recent Creem transactions.
 *
 * Loads up to 50 transactions on mount and whenever `refreshTrigger` changes.
 * Shows a centred spinner while the initial load is in progress.
 *
 * @param props - See {@link Props}.
 */
export function AdminTransactionsTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const [transactions, setTransactions] = useState<CreemTransaction[]>([]);
    const [tabLoading, setTabLoading] = useState(false);

    const fetchTransactions = useCallback(async () => {
        setTabLoading(true);
        try {
            const data = await callAdmin("list_transactions", { page_size: 50 });
            setTransactions(data.items || []);
        } catch { /* noop */ }
        setTabLoading(false);
    }, [callAdmin]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount/refresh
        fetchTransactions();
    }, [fetchTransactions, refreshTrigger]);

    if (tabLoading && transactions.length === 0) {
        return (
            <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
        );
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <Receipt className="h-5 w-5" /> Creem Transactions
                </CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b bg-gray-50 dark:bg-gray-800/50">
                            <th className="text-left p-3 font-medium">ID</th>
                            <th className="text-left p-3 font-medium">Status</th>
                            <th className="text-left p-3 font-medium">Amount</th>
                            <th className="text-left p-3 font-medium">Currency</th>
                            <th className="text-left p-3 font-medium">Customer</th>
                            <th className="text-left p-3 font-medium">Created</th>
                        </tr>
                    </thead>
                    <tbody>
                        {transactions.map((t, i) => (
                            <tr
                                key={t.id || i}
                                className="border-b hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
                            >
                                <td className="p-3 font-mono text-xs">
                                    {truncateId(t.id)}
                                </td>
                                <td className="p-3">
                                    <StatusBadge status={t.status || "unknown"} />
                                </td>
                                <td className="p-3 font-medium">
                                    {t.amount != null
                                        ? `$${(t.amount / 100).toFixed(2)}`
                                        : "—"}
                                </td>
                                <td className="p-3 uppercase">
                                    {t.currency || "—"}
                                </td>
                                <td className="p-3 text-xs">
                                    {t.customer?.email || truncateId(t.customer_id || null, 12)}
                                </td>
                                <td className="p-3 text-xs">
                                    {formatDate(t.created_at || null)}
                                </td>
                            </tr>
                        ))}
                        {transactions.length === 0 && (
                            <tr>
                                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                                    No transactions found
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
