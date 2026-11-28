/**
 * @file AdminSubscriptionsTab.tsx
 * @description Admin dashboard tab for managing Creem subscriptions.  Lists
 * subscriptions with pagination and status filtering, and provides inline
 * actions to pause, resume, cancel, or ban a subscription.  All destructive
 * actions are gated behind a confirmation `AlertDialog`.
 *
 * Key exports:
 * - `AdminSubscriptionsTab` — admin tab component
 *
 * Related modules:
 * - `@/hooks/useCreemAdmin` — authenticated Creem Admin API proxy
 * - `@/types/admin` — `AdminSubscription` type definition
 * - `@/components/admin/AdminHelpers` — `StatusBadge`, `formatDate`, `truncateId`
 */

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Pause, Play, XCircle, ChevronLeft, ChevronRight, Ban } from "lucide-react";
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
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { useToast } from "@/hooks/use-toast";
import { AdminSubscription } from "@/types/admin";
import { StatusBadge, formatDate, truncateId } from "@/components/admin/AdminHelpers";

/** Props for admin tabs that refresh on demand. */
interface Props {
    /** Incrementing integer; when it changes the tab re-fetches its data. */
    refreshTrigger: number;
}

/**
 * Admin tab for managing Creem subscriptions.
 *
 * Supports filtering by status (`all`, `active`, `trialing`, etc.) and
 * client-side pagination (25 per page).  Each row exposes action buttons to
 * pause, resume, cancel, or ban the subscription.  Destructive actions are
 * confirmed via an `AlertDialog` before being sent to the Creem API.
 *
 * @param props - See {@link Props}.
 */
export function AdminSubscriptionsTab({ refreshTrigger }: Props) {
    const { callAdmin } = useCreemAdmin();
    const { toast } = useToast();

    const [subs, setSubs] = useState<AdminSubscription[]>([]);
    const [subsTotal, setSubsTotal] = useState(0);
    const [subsPage, setSubsPage] = useState(1);
    const [subsFilter, setSubsFilter] = useState("all");
    const [tabLoading, setTabLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    const [confirmDialog, setConfirmDialog] = useState<{
        title: string;
        description: string;
        onConfirm: () => void;
    } | null>(null);

    const fetchSubs = useCallback(async () => {
        setTabLoading(true);
        try {
            const data = await callAdmin("list_subscriptions", {
                page: subsPage,
                page_size: 15,
                status_filter: subsFilter,
            });
            setSubs(data.subscriptions || []);
            setSubsTotal(data.total || 0);
        } catch { /* noop */ }
        setTabLoading(false);
    }, [callAdmin, subsPage, subsFilter]);

    useEffect(() => {
        fetchSubs();
    }, [fetchSubs, refreshTrigger]);

    const handleAction = async (action: string, subDbId: string, label: string) => {
        setConfirmDialog({
            title: `${label} this subscription?`,
            description: `This will ${label.toLowerCase()} the selected subscription. This action may affect the user's access immediately.`,
            onConfirm: async () => {
                setActionLoading(subDbId);
                try {
                    await callAdmin(action, { subscription_db_id: subDbId });
                    toast({
                        title: "Success",
                        description: `Subscription ${label.toLowerCase()}d.`,
                    });
                    fetchSubs();
                } catch (err) {
                    toast({
                        title: "Failed",
                        description: err instanceof Error ? err.message : "Error",
                        variant: "destructive",
                    });
                } finally {
                    setActionLoading(null);
                }
            },
        });
    };

    const handleBanUser = (targetUid: string, currentIsBanned: boolean) => {
        const actionLabel = currentIsBanned ? "Unban" : "Ban";
        setConfirmDialog({
            title: `${actionLabel} this user?`,
            description: currentIsBanned
                ? "This will restore the user's access to the application."
                : "This will deny the user access. They will be unable to use the application.",
            onConfirm: async () => {
                setActionLoading(`ban_${targetUid}`);
                try {
                    await callAdmin("admin_ban_user", { target_user_id: targetUid, is_banning: !currentIsBanned });
                    toast({
                        title: "Success",
                        description: `User successfully ${currentIsBanned ? 'unbanned' : 'banned'}.`,
                    });
                    fetchSubs();
                } catch (err) {
                    toast({
                        title: "Failed",
                        description: err instanceof Error ? err.message : "Error",
                        variant: "destructive",
                    });
                } finally {
                    setActionLoading(null);
                }
            },
        });
    };

    const totalPages = Math.ceil(subsTotal / 15);

    if (tabLoading && subs.length === 0) {
        return (
            <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Filters */}
            <div className="flex gap-2 flex-wrap">
                {["all", "active", "trialing", "paused", "canceled", "past_due"].map((f) => (
                    <Button
                        key={f}
                        variant={subsFilter === f ? "default" : "outline"}
                        size="sm"
                        onClick={() => {
                            setSubsFilter(f);
                            setSubsPage(1);
                        }}
                        className="capitalize"
                    >
                        {f === "all" ? "All" : f.replace("_", " ")}
                    </Button>
                ))}
            </div>

            {/* Table */}
            <Card>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b bg-gray-50 dark:bg-gray-800/50">
                                <th className="text-left p-3 font-medium">User</th>
                                <th className="text-left p-3 font-medium">Status</th>
                                <th className="text-left p-3 font-medium">Creem Sub ID</th>
                                <th className="text-left p-3 font-medium">Product ID</th>
                                <th className="text-left p-3 font-medium">Period</th>
                                <th className="text-left p-3 font-medium">Created</th>
                                <th className="text-left p-3 font-medium">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {subs.map((s) => (
                                <tr
                                    key={s.id}
                                    className="border-b hover:bg-gray-50/50 dark:hover:bg-gray-800/30"
                                >
                                    <td className="p-3">
                                        <div className="font-medium text-xs flex items-center gap-1">
                                            {s.user_email}
                                            {s.is_banned && (
                                                <Badge variant="destructive" className="h-4 px-1 text-[10px] leading-none py-0 uppercase">Banned</Badge>
                                            )}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground font-mono">
                                            {s.user_id?.slice(0, 8)}…
                                        </div>
                                    </td>
                                    <td className="p-3">
                                        <StatusBadge status={s.status} />
                                    </td>
                                    <td className="p-3 font-mono text-xs">
                                        {truncateId(s.creem_subscription_id)}
                                    </td>
                                    <td className="p-3 font-mono text-xs">
                                        {truncateId(s.creem_product_id)}
                                    </td>
                                    <td className="p-3 text-xs">
                                        {formatDate(s.current_period_start)} —{" "}
                                        {formatDate(s.current_period_end)}
                                    </td>
                                    <td className="p-3 text-xs">
                                        {formatDate(s.created_at)}
                                    </td>
                                    <td className="p-3">
                                        <div className="flex gap-1">
                                            {s.status === "active" && (
                                                <>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleAction("admin_pause", s.id, "Pause")}
                                                        disabled={actionLoading === s.id}
                                                        className="h-7 px-2 text-purple-600 hover:text-purple-700"
                                                        title="Pause"
                                                    >
                                                        {actionLoading === s.id ? (
                                                            <Loader2 className="h-3 w-3 animate-spin" />
                                                        ) : (
                                                            <Pause className="h-3 w-3" />
                                                        )}
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleAction("admin_cancel", s.id, "Cancel")}
                                                        disabled={actionLoading === s.id}
                                                        className="h-7 px-2 text-red-500 hover:text-red-600"
                                                        title="Cancel"
                                                    >
                                                        <XCircle className="h-3 w-3" />
                                                    </Button>
                                                </>
                                            )}
                                            {s.status === "paused" && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleAction("admin_resume", s.id, "Resume")}
                                                    disabled={actionLoading === s.id}
                                                    className="h-7 px-2 text-green-600 hover:text-green-700"
                                                    title="Resume"
                                                >
                                                    {actionLoading === s.id ? (
                                                        <Loader2 className="h-3 w-3 animate-spin" />
                                                    ) : (
                                                        <Play className="h-3 w-3" />
                                                    )}
                                                </Button>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleBanUser(s.user_id, !!s.is_banned)}
                                                disabled={actionLoading === `ban_${s.user_id}`}
                                                className={`h-7 px-2 ${s.is_banned ? 'text-green-600 hover:text-green-700' : 'text-orange-500 hover:text-orange-600'}`}
                                                title={s.is_banned ? "Unban User" : "Ban User"}
                                            >
                                                {actionLoading === `ban_${s.user_id}` ? (
                                                    <Loader2 className="h-3 w-3 animate-spin" />
                                                ) : (
                                                    <Ban className="h-3 w-3" />
                                                )}
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {subs.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                                        No subscriptions found
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                        Showing {(subsPage - 1) * 15 + 1}–
                        {Math.min(subsPage * 15, subsTotal)} of {subsTotal}
                    </p>
                    <div className="flex gap-2 items-center">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={subsPage <= 1}
                            onClick={() => setSubsPage((p) => p - 1)}
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="text-sm px-2">
                            {subsPage} / {totalPages}
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={subsPage >= totalPages}
                            onClick={() => setSubsPage((p) => p + 1)}
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Confirmation AlertDialog */}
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
