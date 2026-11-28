/**
 * @file AdminDiscountsTab.tsx
 * @description Admin dashboard tab for managing Creem discount codes.
 * Lists existing discounts, allows creation of new percentage or fixed-amount
 * discounts, and supports deletion with a confirmation dialog.
 *
 * Key exports:
 * - `AdminDiscountsTab` — admin tab component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 * - `@/types/admin` — `LocalDiscount`, `CreemProduct` type definitions
 * - `@/components/admin/AdminHelpers` — `StatusBadge`, `formatDate`
 */

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Tag, Percent, Trash2, Loader2 } from "lucide-react";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { useToast } from "@/hooks/use-toast";
import { LocalDiscount, CreemProduct } from "@/types/admin";
import { StatusBadge, formatDate } from "@/components/admin/AdminHelpers";

/** Props for admin tabs that refresh on demand. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin tab for managing Creem discount codes.
 *
 * Displays a table of existing discounts and a creation form.  Supports
 * percentage and fixed-amount discount types with configurable duration
 * (`once`, `forever`, `repeating`).  Deletion requires confirmation via an
 * `AlertDialog`.
 *
 * @param props - See {@link Props}.
 */
export function AdminDiscountsTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const { toast } = useToast();

    const [discounts, setDiscounts] = useState<LocalDiscount[]>([]);
    const [products, setProducts] = useState<CreemProduct[]>([]);
    const [tabLoading, setTabLoading] = useState(false);

    // Discount Form
    const [discountForm, setDiscountForm] = useState({
        name: "",
        type: "percentage" as "percentage" | "fixed",
        percentage: "10",
        amount: "5",
        currency: "USD",
        duration: "once" as "forever" | "once" | "repeating",
        duration_in_months: "3",
        code: "",
        expiry_date: "",
        max_redemptions: "",
        applies_to_products: [] as string[],
    });
    const [discountCreating, setDiscountCreating] = useState(false);
    const [discountDeleting, setDiscountDeleting] = useState<string | null>(null);

    const [confirmDialog, setConfirmDialog] = useState<{
        title: string;
        description: string;
        onConfirm: () => void;
    } | null>(null);

    const fetchDiscounts = useCallback(async () => {
        setTabLoading(true);
        try {
            const data = await callAdmin("list_discounts", { mode: "live" });
            setDiscounts(data.discounts || []);
            const prodData = await callAdmin("list_products");
            setProducts(prodData.items || []);
        } catch { /* noop */ }
        setTabLoading(false);
    }, [callAdmin]);

    useEffect(() => {
        fetchDiscounts();
    }, [fetchDiscounts, refreshTrigger]);

    const handleCreateDiscountSubmit = async () => {
        const { name, type, duration, applies_to_products, code } = discountForm;
        if (!name.trim()) {
            toast({ title: "Error", description: "Nama diskon wajib diisi.", variant: "destructive" });
            return;
        }
        if (applies_to_products.length === 0) {
            toast({ title: "Error", description: "Pilih minimal satu produk.", variant: "destructive" });
            return;
        }

        const payload: Record<string, unknown> = {
            name: name.trim(),
            type,
            duration,
            applies_to_products,
        };

        if (type === "percentage") {
            payload.percentage = parseFloat(discountForm.percentage) || 0;
        } else {
            payload.amount = parseFloat(discountForm.amount) || 0;
            payload.currency = discountForm.currency;
        }

        if (code.trim()) payload.code = code.trim();
        if (discountForm.expiry_date) payload.expiry_date = new Date(discountForm.expiry_date).toISOString();
        if (discountForm.max_redemptions) payload.max_redemptions = parseInt(discountForm.max_redemptions);
        if (duration === "repeating" && discountForm.duration_in_months) {
            payload.duration_in_months = parseInt(discountForm.duration_in_months);
        }

        setDiscountCreating(true);
        try {
            await callAdmin("create_discount", payload);
            toast({ title: "✅ Diskon Dibuat!", description: `Diskon "${name}" berhasil dibuat.` });
            setDiscountForm(f => ({ ...f, name: "", code: "", expiry_date: "", max_redemptions: "" }));
            fetchDiscounts();
        } catch (err) {
            toast({
                title: "Gagal Buat Diskon",
                description: err instanceof Error ? err.message : "Error",
                variant: "destructive",
            });
        } finally {
            setDiscountCreating(false);
        }
    };

    const handleDeleteDiscountAction = async (creemId: string, discountName: string) => {
        setConfirmDialog({
            title: `Hapus diskon "${discountName}"?`,
            description: "Aksi ini tidak bisa dibatalkan. Diskon akan langsung tidak aktif.",
            onConfirm: async () => {
                setDiscountDeleting(creemId);
                try {
                    await callAdmin("delete_discount", { discount_id: creemId });
                    toast({ title: "Diskon Dihapus", description: `"${discountName}" berhasil dihapus.` });
                    fetchDiscounts();
                } catch (err) {
                    toast({
                        title: "Gagal Hapus",
                        description: err instanceof Error ? err.message : "Error",
                        variant: "destructive",
                    });
                } finally {
                    setDiscountDeleting(null);
                }
            },
        });
    };

    const toggleProduct = (productId: string) => {
        setDiscountForm(f => ({
            ...f,
            applies_to_products: f.applies_to_products.includes(productId)
                ? f.applies_to_products.filter(p => p !== productId)
                : [...f.applies_to_products, productId],
        }));
    };

    if (tabLoading && discounts.length === 0) {
        return (
            <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Plus className="h-5 w-5 text-green-500" /> Buat Diskon Baru
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Nama Diskon *
                            </label>
                            <input
                                type="text"
                                value={discountForm.name}
                                onChange={e => setDiscountForm(f => ({ ...f, name: e.target.value }))}
                                placeholder="contoh: Holiday Sale"
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Kode Diskon (opsional, auto-generate jika kosong)
                            </label>
                            <input
                                type="text"
                                value={discountForm.code}
                                onChange={e => setDiscountForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                                placeholder="contoh: SAVE20"
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Tipe *
                            </label>
                            <select
                                value={discountForm.type}
                                onChange={e => setDiscountForm(f => ({ ...f, type: e.target.value as "percentage" | "fixed" }))}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <option value="percentage">Percentage (%)</option>
                                <option value="fixed">Fixed Amount</option>
                            </select>
                        </div>
                        {discountForm.type === "percentage" ? (
                            <div>
                                <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                    Persentase (1-100) *
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    max={100}
                                    value={discountForm.percentage}
                                    onChange={e => setDiscountForm(f => ({ ...f, percentage: e.target.value }))}
                                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                                />
                            </div>
                        ) : (
                            <>
                                <div>
                                    <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                        Jumlah *
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={discountForm.amount}
                                        onChange={e => setDiscountForm(f => ({ ...f, amount: e.target.value }))}
                                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                        Mata Uang *
                                    </label>
                                    <input
                                        type="text"
                                        value={discountForm.currency}
                                        onChange={e => setDiscountForm(f => ({ ...f, currency: e.target.value.toUpperCase() }))}
                                        placeholder="USD"
                                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                                    />
                                </div>
                            </>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Durasi *
                            </label>
                            <select
                                value={discountForm.duration}
                                onChange={e => setDiscountForm(f => ({ ...f, duration: e.target.value as "forever" | "once" | "repeating" }))}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <option value="once">Once (sekali pakai)</option>
                                <option value="forever">Forever (selamanya)</option>
                                <option value="repeating">Repeating (berulang)</option>
                            </select>
                        </div>
                        {discountForm.duration === "repeating" && (
                            <div>
                                <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                    Durasi (bulan)
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    value={discountForm.duration_in_months}
                                    onChange={e => setDiscountForm(f => ({ ...f, duration_in_months: e.target.value }))}
                                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                                />
                            </div>
                        )}
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Maks. Redemptions (opsional)
                            </label>
                            <input
                                type="number"
                                min={1}
                                value={discountForm.max_redemptions}
                                onChange={e => setDiscountForm(f => ({ ...f, max_redemptions: e.target.value }))}
                                placeholder="Tidak terbatas"
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Tanggal Kedaluwarsa (opsional)
                            </label>
                            <input
                                type="datetime-local"
                                value={discountForm.expiry_date}
                                onChange={e => setDiscountForm(f => ({ ...f, expiry_date: e.target.value }))}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-2 text-muted-foreground">
                            Berlaku untuk Produk * (pilih minimal 1)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            {products.length > 0 ? products.map(p => (
                                <label
                                    key={p.id}
                                    className={`flex items-center gap-2 p-2.5 rounded-md border cursor-pointer transition-colors ${discountForm.applies_to_products.includes(p.id)
                                        ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                                        : "border-input hover:bg-gray-50 dark:hover:bg-gray-800/50"
                                        }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={discountForm.applies_to_products.includes(p.id)}
                                        onChange={() => toggleProduct(p.id)}
                                        className="rounded"
                                    />
                                    <div className="text-xs">
                                        <div className="font-medium">{p.name || p.id}</div>
                                        <div className="text-muted-foreground font-mono text-[10px]">
                                            {p.id.slice(0, 20)}{p.id.length > 20 ? "…" : ""}
                                        </div>
                                    </div>
                                </label>
                            )) : (
                                <p className="text-xs text-muted-foreground col-span-full">
                                    Produk sedang dimuat...
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="pt-2">
                        <Button
                            onClick={handleCreateDiscountSubmit}
                            disabled={discountCreating || !discountForm.name.trim() || discountForm.applies_to_products.length === 0}
                            className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                        >
                            {discountCreating ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Tag className="h-4 w-4" />
                            )}
                            Buat Diskon
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Percent className="h-5 w-5" /> Daftar Diskon
                    </CardTitle>
                </CardHeader>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b bg-gray-50 dark:bg-gray-800/50">
                                <th className="text-left p-3 font-medium">Kode</th>
                                <th className="text-left p-3 font-medium">Nama</th>
                                <th className="text-left p-3 font-medium">Tipe</th>
                                <th className="text-left p-3 font-medium">Nilai</th>
                                <th className="text-left p-3 font-medium">Durasi</th>
                                <th className="text-left p-3 font-medium">Status</th>
                                <th className="text-left p-3 font-medium">Redeemed</th>
                                <th className="text-left p-3 font-medium">Kedaluwarsa</th>
                                <th className="text-left p-3 font-medium">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {discounts.map((d) => (
                                <tr
                                    key={d.id}
                                    className="border-b hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
                                >
                                    <td className="p-3 font-mono text-xs font-bold">
                                        {d.code}
                                    </td>
                                    <td className="p-3 text-xs">
                                        {d.name}
                                    </td>
                                    <td className="p-3">
                                        <Badge className={
                                            d.type === "percentage"
                                                ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                                                : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                                        }>
                                            {d.type}
                                        </Badge>
                                    </td>
                                    <td className="p-3 font-mono text-xs">
                                        {d.type === "percentage"
                                            ? `${d.percentage}%`
                                            : `${d.amount} ${d.currency || ""}`
                                        }
                                    </td>
                                    <td className="p-3 text-xs capitalize">
                                        {d.duration}
                                        {d.duration === "repeating" && d.duration_in_months
                                            ? ` (${d.duration_in_months} bln)`
                                            : ""}
                                    </td>
                                    <td className="p-3">
                                        <StatusBadge status={d.status} />
                                    </td>
                                    <td className="p-3 text-xs text-center">
                                        {d.redeem_count || 0}
                                        {d.max_redemptions ? ` / ${d.max_redemptions}` : ""}
                                    </td>
                                    <td className="p-3 text-xs">
                                        {d.expiry_date ? formatDate(d.expiry_date) : "—"}
                                    </td>
                                    <td className="p-3">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => d.creem_id && handleDeleteDiscountAction(d.creem_id, d.name)}
                                            disabled={discountDeleting === d.creem_id || !d.creem_id}
                                            className="h-7 px-2 text-red-500 hover:text-red-600"
                                            title="Hapus Diskon"
                                        >
                                            {discountDeleting === d.creem_id ? (
                                                <Loader2 className="h-3 w-3 animate-spin" />
                                            ) : (
                                                <Trash2 className="h-3 w-3" />
                                            )}
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                            {discounts.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="p-8 text-center text-muted-foreground">
                                        Belum ada diskon yang dibuat
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <AlertDialog open={!!confirmDialog} onOpenChange={(open) => !open && setConfirmDialog(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{confirmDialog?.title}</AlertDialogTitle>
                        <AlertDialogDescription>{confirmDialog?.description}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700"
                            onClick={async () => {
                                await confirmDialog?.onConfirm();
                                setConfirmDialog(null);
                            }}
                        >
                            Confirm
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
