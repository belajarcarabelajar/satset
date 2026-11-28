/**
 * @file AdminProductsTab.tsx
 * @description Admin dashboard tab that lists Creem products (subscription plans).
 * Fetches the full product catalogue from the `list_products` endpoint and renders
 * a table with product names, IDs, prices, and active status.
 *
 * Key exports:
 * - `AdminProductsTab` — admin tab component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 * - `@/types/admin` — `CreemProduct` type definition
 * - `@/components/admin/AdminHelpers` — `truncateId`
 */

import { useState, useEffect, useCallback } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Package, Loader2 } from "lucide-react";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { CreemProduct } from "@/types/admin";
import { truncateId } from "@/components/admin/AdminHelpers";

/** Props for admin tabs that refresh on demand. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin tab displaying the Creem product catalogue.
 *
 * Loads all products on mount and whenever `refreshTrigger` changes.
 * Shows a centred spinner while the initial load is in progress.
 *
 * @param props - See {@link Props}.
 */
export function AdminProductsTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const [products, setProducts] = useState<CreemProduct[]>([]);
    const [tabLoading, setTabLoading] = useState(false);

    const fetchProducts = useCallback(async () => {
        setTabLoading(true);
        try {
            const data = await callAdmin("list_products");
            setProducts(data.items || []);
        } catch { /* noop */ }
        setTabLoading(false);
    }, [callAdmin]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount/refresh
        fetchProducts();
    }, [fetchProducts, refreshTrigger]);

    if (tabLoading && products.length === 0) {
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
                    <Package className="h-5 w-5" /> Creem Products
                </CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b bg-gray-50 dark:bg-gray-800/50">
                            <th className="text-left p-3 font-medium">ID</th>
                            <th className="text-left p-3 font-medium">Name</th>
                            <th className="text-left p-3 font-medium">Price</th>
                            <th className="text-left p-3 font-medium">Billing</th>
                            <th className="text-left p-3 font-medium">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {products.map((p, i) => (
                            <tr
                                key={p.id || i}
                                className="border-b hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
                            >
                                <td className="p-3 font-mono text-xs">
                                    {truncateId(p.id, 20)}
                                </td>
                                <td className="p-3 font-medium">
                                    {p.name || "—"}
                                </td>
                                <td className="p-3">
                                    {p.price != null
                                        ? `$${(p.price / 100).toFixed(2)}`
                                        : "—"}
                                </td>
                                <td className="p-3 capitalize">
                                    {p.billing_type || p.billing_period || "—"}
                                </td>
                                <td className="p-3">
                                    <Badge
                                        className={
                                            p.active !== false
                                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                                : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400"
                                        }
                                    >
                                        {p.active !== false ? "Active" : "Inactive"}
                                    </Badge>
                                </td>
                            </tr>
                        ))}
                        {products.length === 0 && (
                            <tr>
                                <td colSpan={5} className="p-8 text-center text-muted-foreground">
                                    No products found
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
