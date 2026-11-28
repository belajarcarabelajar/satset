/**
 * @file AdminCustomersTab.tsx
 * @description Admin dashboard tab that lists Creem customers.  Fetches up to
 * 50 customers from the `list_customers` Creem Admin API endpoint and renders
 * them in a table.  Refreshes when `refreshTrigger` increments.
 *
 * Key exports:
 * - `AdminCustomersTab` — admin tab component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 * - `@/types/admin` — `CreemCustomer` type definition
 * - `@/components/admin/AdminHelpers` — `formatDate`, `truncateId`
 */

import { useState, useEffect, useCallback } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Loader2 } from "lucide-react";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { CreemCustomer } from "@/types/admin";
import { formatDate, truncateId } from "@/components/admin/AdminHelpers";

/** Props shared by all admin tabs that respond to manual refresh triggers. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin tab that displays a paginated list of Creem customers.
 *
 * Loads up to 50 customers on mount and whenever `refreshTrigger` changes.
 * Shows a centred spinner while the initial load is in progress.
 *
 * @param props - See {@link Props}.
 */
export function AdminCustomersTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const [customers, setCustomers] = useState<CreemCustomer[]>([]);
    const [tabLoading, setTabLoading] = useState(false);

    const fetchCustomers = useCallback(async () => {
        setTabLoading(true);
        try {
            const data = await callAdmin("list_customers", { page_size: 50 });
            setCustomers(data.items || []);
        } catch { /* noop */ }
        setTabLoading(false);
    }, [callAdmin]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount/refresh
        fetchCustomers();
    }, [fetchCustomers, refreshTrigger]);

    if (tabLoading && customers.length === 0) {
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
                    <Users className="h-5 w-5" /> Creem Customers
                </CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b bg-gray-50 dark:bg-gray-800/50">
                            <th className="text-left p-3 font-medium">ID</th>
                            <th className="text-left p-3 font-medium">Email</th>
                            <th className="text-left p-3 font-medium">Name</th>
                            <th className="text-left p-3 font-medium">Country</th>
                            <th className="text-left p-3 font-medium">Created</th>
                        </tr>
                    </thead>
                    <tbody>
                        {customers.map((c, i) => (
                            <tr
                                key={c.id || i}
                                className="border-b hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
                            >
                                <td className="p-3 font-mono text-xs">
                                    {truncateId(c.id)}
                                </td>
                                <td className="p-3">{c.email || "—"}</td>
                                <td className="p-3">{c.name || "—"}</td>
                                <td className="p-3">{c.country || "—"}</td>
                                <td className="p-3 text-xs">
                                    {formatDate(c.created_at || null)}
                                </td>
                            </tr>
                        ))}
                        {customers.length === 0 && (
                            <tr>
                                <td colSpan={5} className="p-8 text-center text-muted-foreground">
                                    No customers found
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
