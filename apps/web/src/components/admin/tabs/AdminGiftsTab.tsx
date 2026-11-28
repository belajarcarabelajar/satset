/**
 * @file AdminGiftsTab.tsx
 * @description Admin dashboard tab for gifting Pro or Team subscriptions to users.
 * Lets an admin look up a user by email or user ID, choose a tier and duration,
 * and send the gift.  Lists previously gifted subscriptions for reference.
 *
 * Key exports:
 * - `AdminGiftsTab` — admin tab component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 * - `@/types/admin` — `AdminSubscription` type definition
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
import { Gift, CreditCard, Send, Loader2 } from "lucide-react";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { useToast } from "@/hooks/use-toast";
import { AdminSubscription } from "@/types/admin";
import { StatusBadge, formatDate } from "@/components/admin/AdminHelpers";

/** Props for admin tabs that refresh on demand. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin tab for gifting subscriptions to users.
 *
 * Provides a form to specify a target user (email or ID), subscription tier
 * (`pro` or `team`), and duration in days.  Sends the gift via the Creem Admin
 * API and lists previously gifted subscriptions below.  Requires confirmation
 * before sending.
 *
 * @param props - See {@link Props}.
 */
export function AdminGiftsTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const { toast } = useToast();

    const [gifts, setGifts] = useState<AdminSubscription[]>([]);
    const [tabLoading, setTabLoading] = useState(false);

    // Gift Form State
    const [giftTarget, setGiftTarget] = useState("");
    const [giftTier, setGiftTier] = useState<"pro" | "team">("pro");
    const [giftDuration, setGiftDuration] = useState(365);
    const [giftSending, setGiftSending] = useState(false);

    const [confirmDialog, setConfirmDialog] = useState<{
        title: string;
        description: string;
        onConfirm: () => void;
    } | null>(null);

    const fetchGifts = useCallback(async () => {
        setTabLoading(true);
        try {
            const data = await callAdmin("admin_list_gifts");
            setGifts(data.gifts || []);
        } catch { /* noop */ }
        setTabLoading(false);
    }, [callAdmin]);

    useEffect(() => {
        fetchGifts();
    }, [fetchGifts, refreshTrigger]);

    const handleSendGift = () => {
        if (!giftTarget.trim()) {
            toast({ title: "Error", description: "Masukkan UUID atau email penerima.", variant: "destructive" });
            return;
        }
        setConfirmDialog({
            title: `Kirim gift ${giftTier.toUpperCase()}?`,
            description: `Akan mengirim gift ${giftTier.toUpperCase()} (${giftDuration} hari) ke "${giftTarget}". Aksi ini tidak bisa dibatalkan.`,
            onConfirm: async () => {
                setGiftSending(true);
                try {
                    const data = await callAdmin("admin_gift_subscription", {
                        target_identifier: giftTarget.trim(),
                        plan_tier: giftTier,
                        duration_days: giftDuration,
                    });
                    toast({
                        title: "🎁 Gift Berhasil!",
                        description: `${data.plan_tier?.toUpperCase()} diberikan ke ${data.target_email || data.target_user_id}`,
                    });
                    setGiftTarget("");
                    fetchGifts();
                } catch (err) {
                    toast({
                        title: "Gift Gagal",
                        description: err instanceof Error ? err.message : "Error",
                        variant: "destructive",
                    });
                } finally {
                    setGiftSending(false);
                }
            },
        });
    };

    if (tabLoading && gifts.length === 0) {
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
                        <Gift className="h-5 w-5 text-amber-500" /> Kirim Gift Subscription
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                UUID atau Email Penerima
                            </label>
                            <input
                                type="text"
                                value={giftTarget}
                                onChange={(e) => setGiftTarget(e.target.value)}
                                placeholder="contoh: user@email.com atau 00000000-0000-..."
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Tier
                            </label>
                            <select
                                value={giftTier}
                                onChange={(e) => setGiftTier(e.target.value as "pro" | "team")}
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <option value="pro">Pro</option>
                                <option value="team">Team</option>
                            </select>
                        </div>
                    </div>
                    <div className="flex items-end gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1.5 text-muted-foreground">
                                Durasi (hari)
                            </label>
                            <input
                                type="number"
                                value={giftDuration}
                                onChange={(e) => setGiftDuration(Number(e.target.value) || 365)}
                                min={1}
                                max={3650}
                                className="w-32 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>
                        <Button
                            onClick={handleSendGift}
                            disabled={giftSending || !giftTarget.trim()}
                            className="gap-2 bg-amber-600 hover:bg-amber-700 text-white"
                        >
                            {giftSending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Send className="h-4 w-4" />
                            )}
                            Kirim Gift
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <CreditCard className="h-5 w-5" /> Riwayat Gift
                    </CardTitle>
                </CardHeader>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b bg-gray-50 dark:bg-gray-800/50">
                                <th className="text-left p-3 font-medium">Penerima</th>
                                <th className="text-left p-3 font-medium">Tier</th>
                                <th className="text-left p-3 font-medium">Status</th>
                                <th className="text-left p-3 font-medium">Berlaku</th>
                                <th className="text-left p-3 font-medium">Dikirim</th>
                            </tr>
                        </thead>
                        <tbody>
                            {gifts.map((g) => (
                                <tr
                                    key={g.id}
                                    className="border-b hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
                                >
                                    <td className="p-3">
                                        <div className="font-medium text-xs">
                                            {g.user_email || "Unknown"}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground font-mono">
                                            {g.user_id?.slice(0, 8)}…
                                        </div>
                                    </td>
                                    <td className="p-3">
                                        <Badge className={
                                            g.plan_tier === "team"
                                                ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400"
                                                : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                                        }>
                                            {(g.plan_tier || "pro").toUpperCase()}
                                        </Badge>
                                    </td>
                                    <td className="p-3">
                                        <StatusBadge status={g.status} />
                                    </td>
                                    <td className="p-3 text-xs">
                                        {formatDate(g.current_period_start)} —{" "}
                                        {formatDate(g.current_period_end)}
                                    </td>
                                    <td className="p-3 text-xs">
                                        {formatDate(g.created_at)}
                                    </td>
                                </tr>
                            ))}
                            {gifts.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="p-8 text-center text-muted-foreground">
                                        Belum ada gift yang dikirim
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
