/**
 * @file Team workspace management dashboard page.
 *
 * @route /app/team
 * @access Protected — requires authentication and an active Team subscription.
 * @exports TeamDashboard — Default page component for managing team members, roles, analytics, and audit logs.
 * @see src/hooks/useTeam.ts for team data hooks and role management mutations.
 * @see src/api/teamApi.ts for the underlying Supabase team queries.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Users, UserPlus, Trash2, Crown, ChevronRight, Activity, Settings, BarChart, AlertTriangle, LogOut, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSubscription } from "@/hooks/useSubscription";
import { usePlanStatus } from "@/hooks/usePlanStatus";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import {
    useTeam,
    useTeamAnalytics,
    useTeamActivity,
    useTeamContributors,
    useUpdateTeamRole,
    useTransferTeamOwnership,
    useTeamAuditLogs,
    TeamRole
} from "@/hooks/useTeam";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Team workspace dashboard component.
 *
 * Provides a full workspace management interface: member list with role
 * management (owner/admin/member), seat usage, invite-by-email, removal,
 * ownership transfer, team analytics charts (activity over time), contributor
 * rankings, and audit logs. Non-Team subscribers see an upgrade prompt.
 *
 * @route /app/team
 * @returns The TeamDashboard page UI.
 */
const TeamDashboard = () => {
    const navigate = useNavigate();
    const { isTeam, isLoading: isSubLoading, subscription, isCreatorBypass } = useSubscription();
    const { user } = useSupabaseAuth();
    const { creatorTeamIds } = usePlanStatus();

    const metadata = subscription?.metadata as Record<string, unknown> | undefined;
    const purchasedSeats = Math.max(1, parseInt(metadata?.units?.toString() || "1") || 1);

    // We fetch the team id first just so we can fetch analytics early
    const { team: partialTeam } = useTeam({ purchasedSeats });
    const { data: analytics, isLoading: isAnalyticsLoading } = useTeamAnalytics(partialTeam?.id);

    const effectivePurchasedSeats = analytics?.purchasedSeats ?? purchasedSeats;

    const {
        team,
        members,
        isLoading: isTeamLoading,
        isOwnerOrAdmin,
        createTeam,
        isCreatingTeam,
        removeMember,
        isRemovingMember,
        inviteMember,
        isInviting,
        currentUserRole,
        leaveTeam,
        isLeavingTeam
    } = useTeam({ purchasedSeats: effectivePurchasedSeats });

    const { data: activity, isLoading: isActivityLoading } = useTeamActivity(team?.id);
    const { data: contributors } = useTeamContributors(team?.id);

    const updateRole = useUpdateTeamRole();
    const transferOwnership = useTransferTeamOwnership();

    // Only the team on screen counts: a user can belong to several teams.
    const isCreatorTeam = !!team && creatorTeamIds.includes(team.id);

    // Instead of using the current user's literal purchasedSeats, we use the team's analytics purchasedSeats
    // if available, as that correctly represents the Team Owner's subscription.
    const isUnlimited = isCreatorBypass || isCreatorTeam || (currentUserRole === 'owner' && isTeam) || (effectivePurchasedSeats > 100);
    const usedSeats = members?.length || 1;
    const seatsAreFull = !isUnlimited && usedSeats >= effectivePurchasedSeats;

    const isMemberOfATeam = !!team;

    const [isInviteOpen, setIsInviteOpen] = useState(false);
    const [inviteEmail, setInviteEmail] = useState("");
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'permissions' | 'audit'>('permissions');
    const [removeMemberTarget, setRemoveMemberTarget] = useState<{ userId: string; name: string } | null>(null);
    const [transferTarget, setTransferTarget] = useState<{ userId: string; name: string } | null>(null);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [auditPage, setAuditPage] = useState(0);

    const { data: auditData, isLoading: isAuditLoading } = useTeamAuditLogs(team?.id, auditPage);

    const title = "Team Dashboard - Satset Note-taking";
    const description = "Manage your team members and view analytics.";

    if (isSubLoading || isTeamLoading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!isTeam && !isMemberOfATeam) {
        return (
            <div className="container mx-auto px-4 py-8 max-w-4xl text-center">
                <Crown className="mx-auto h-12 w-12 text-blue-500 mb-4" />
                <h1 className="text-2xl font-bold mb-2">Upgrade to Team</h1>
                <p className="text-gray-500 mb-6">You need an active Team subscription to access this page.</p>
                <Link to="/pricing">
                    <Button>View Pricing</Button>
                </Link>
            </div>
        );
    }

    if (!team) {
        return (
            <div className="container mx-auto px-4 py-8 max-w-4xl text-center">
                <Crown className="mx-auto h-12 w-12 text-blue-500 mb-4" />
                <h1 className="text-2xl font-bold mb-2">Welcome to your Team</h1>
                <p className="text-gray-500 mb-6">Create a team workspace to start inviting members and collaborating.</p>
                <Button
                    onClick={async () => {
                        try {
                            await createTeam("My Team Workspace");
                            toast.success("Team created successfully!");
                        } catch (err: unknown) {
                            const errStr = err instanceof Error ? err.message : typeof err === 'object' ? JSON.stringify(err) : String(err);
                            toast.error("Failed to create team: " + errStr);
                        }
                    }}
                    disabled={isCreatingTeam}
                >
                    {isCreatingTeam ? "Creating..." : "Set Up Team"}
                </Button>
            </div>
        );
    }

    return (
        <>
            <Helmet>
                <title>{title}</title>
                <meta name="description" content={description} />
            </Helmet>

            <div className="container mx-auto px-4 py-8 max-w-6xl">
                {/* Back Button */}
                <Button
                    variant="ghost"
                    className="mb-4 gap-2 -ml-2 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                    onClick={() => navigate(-1)}
                >
                    <ChevronLeft className="h-4 w-4" />
                    Go Back
                </Button>

                <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-bold mb-2">{team.name}</h1>
                        <p className="text-gray-600 dark:text-gray-400">
                            Manage your team members, roles, and organization analytics.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-4 md:mt-0">
                        {/* Leave Team button for non-owners */}
                        {currentUserRole && currentUserRole !== 'owner' && (
                            <Button
                                variant="outline"
                                className="gap-2 text-red-500 border-red-200 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-900/20"
                                onClick={() => setShowLeaveDialog(true)}
                                disabled={isLeavingTeam}
                            >
                                <LogOut className="h-4 w-4" />
                                Leave Team
                            </Button>
                        )}
                        {isOwnerOrAdmin && (
                            <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
                                <DialogTrigger asChild>
                                    <Button className="gap-2">
                                        <UserPlus className="h-4 w-4" />
                                        Invite Member
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="w-[95vw] sm:max-w-[425px] p-4 sm:p-6">
                                    <DialogHeader>
                                        <DialogTitle>Invite a team member</DialogTitle>
                                        <DialogDescription>
                                            Enter the email of the person you want to invite. They must have an existing Satset account.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="py-4 space-y-4">
                                        {seatsAreFull && (
                                            <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 rounded-lg text-sm">
                                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                                All seats are in use ({usedSeats}/{effectivePurchasedSeats}). Purchase more seats or contact the creator to invite additional members.
                                            </div>
                                        )}
                                        <div className="space-y-2">
                                            <Label htmlFor="email">Email address</Label>
                                            <Input
                                                id="email"
                                                type="email"
                                                placeholder="colleague@example.com"
                                                value={inviteEmail}
                                                onChange={(e) => setInviteEmail(e.target.value)}
                                                autoFocus
                                            />
                                        </div>
                                    </div>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setIsInviteOpen(false)} disabled={isInviting}>
                                            Cancel
                                        </Button>
                                        <Button
                                            disabled={!inviteEmail || isInviting || seatsAreFull}
                                            onClick={async () => {
                                                if (!team) return;
                                                try {
                                                    await inviteMember({ teamId: team.id, email: inviteEmail });
                                                    toast.success(`Successfully invited ${inviteEmail}`);
                                                    setIsInviteOpen(false);
                                                    setInviteEmail("");
                                                } catch (err: unknown) {
                                                    toast.error(err instanceof Error ? err.message : "Failed to invite member");
                                                }
                                            }}
                                        >
                                            {isInviting ? "Inviting..." : "Send Invite"}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        )}
                        {isOwnerOrAdmin && (
                            <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                                <DialogTrigger asChild>
                                    <Button variant="outline" className="gap-2">
                                        <Settings className="h-4 w-4" />
                                        Team Settings
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="w-[95vw] max-w-3xl max-h-[85vh] overflow-y-auto p-4 sm:p-6">
                                    <DialogHeader>
                                        <DialogTitle>Team Settings</DialogTitle>
                                        <DialogDescription>View permissions and team activity logs.</DialogDescription>
                                    </DialogHeader>
                                    <div className="flex overflow-x-auto border-b border-gray-200 dark:border-gray-800 mb-2 scrollbar-hide">
                                        <button
                                            onClick={() => setActiveTab('permissions')}
                                            className={`px-4 py-2 text-sm font-medium ${activeTab === 'permissions' ? 'border-b-2 border-primary text-primary' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            Roles & Permissions
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('audit')}
                                            className={`px-4 py-2 text-sm font-medium ${activeTab === 'audit' ? 'border-b-2 border-primary text-primary' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            Audit Logs
                                        </button>
                                    </div>

                                    {activeTab === 'permissions' && (
                                        <div className="space-y-4 py-2">
                                            <h4 className="text-sm font-semibold">Permission Matrix</h4>
                                            <div className="border border-gray-200 dark:border-gray-800 rounded-lg overflow-x-auto">
                                                <table className="w-full text-sm text-left">
                                                    <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800">
                                                        <tr>
                                                            <th className="px-4 py-3 font-medium text-gray-700 dark:text-gray-300 min-w-[200px]">Action</th>
                                                            <th className="px-4 py-3 font-medium text-center text-gray-700 dark:text-gray-300">Owner</th>
                                                            <th className="px-4 py-3 font-medium text-center text-gray-700 dark:text-gray-300">Admin</th>
                                                            <th className="px-4 py-3 font-medium text-center text-gray-700 dark:text-gray-300">Member</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-950">
                                                        {[
                                                            { action: "Create and edit personal notes", o: true, a: true, m: true },
                                                            { action: "View team shared notes", o: true, a: true, m: true },
                                                            { action: "Invite new members", o: true, a: true, m: false },
                                                            { action: "Remove members", o: true, a: true, m: false },
                                                            { action: "Change member roles (to Admin/Member)", o: true, a: true, m: false },
                                                            { action: "View team audit logs", o: true, a: true, m: false },
                                                            { action: "Transfer ownership", o: true, a: false, m: false },
                                                            { action: "Manage billing & subscription", o: true, a: false, m: false },
                                                            { action: "Delete team", o: true, a: false, m: false },
                                                        ].map((row, idx) => (
                                                            <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/50 transition-colors">
                                                                <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{row.action}</td>
                                                                <td className="px-4 py-3 text-center">{row.o ? "✅" : "❌"}</td>
                                                                <td className="px-4 py-3 text-center">{row.a ? "✅" : "❌"}</td>
                                                                <td className="px-4 py-3 text-center">{row.m ? "✅" : "❌"}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {activeTab === 'audit' && (
                                        <div className="space-y-4 py-2">
                                            <h4 className="text-sm font-semibold">Activity Logs</h4>
                                            {isAuditLoading ? (
                                                <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
                                            ) : auditData?.logs && auditData.logs.length > 0 ? (
                                                <>
                                                    <div className="border border-gray-200 dark:border-gray-800 rounded-lg overflow-hidden divide-y divide-gray-100 dark:divide-gray-800">
                                                        {auditData.logs.map(log => {
                                                            const actorName = members?.find(m => m.user_id === log.actor_id)?.profiles?.display_name || "Former member";
                                                            const targetName = log.target_user_id ? (members?.find(m => m.user_id === log.target_user_id)?.profiles?.display_name || "Former member") : '';

                                                            let actionText = log.action;
                                                            if (log.action === 'change_role') actionText = `changed role of ${targetName} to ${(log.details as Record<string, unknown>)?.new_role}`;
                                                            if (log.action === 'add_member') actionText = `invited ${targetName} to the team`;
                                                            if (log.action === 'remove_member') actionText = `removed ${targetName} from the team`;
                                                            if (log.action === 'transfer_ownership') actionText = `transferred ownership to ${targetName}`;

                                                            return (
                                                                <div key={log.id} className="px-4 py-3 flex flex-col gap-1 hover:bg-gray-50 dark:hover:bg-gray-900/50">
                                                                    <p className="text-sm text-gray-800 dark:text-gray-200">
                                                                        <span className="font-semibold">{actorName}</span> {actionText}
                                                                    </p>
                                                                    <p className="text-xs text-gray-500">
                                                                        {new Date(log.created_at).toLocaleString()}
                                                                    </p>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                    {/* Pagination controls */}
                                                    <div className="flex flex-wrap items-center justify-between pt-2 gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            disabled={auditPage === 0}
                                                            onClick={() => setAuditPage(p => Math.max(0, p - 1))}
                                                            className="gap-1 text-xs"
                                                        >
                                                            <ChevronLeft className="h-3 w-3" /> Previous
                                                        </Button>
                                                        <span className="text-xs text-gray-500">
                                                            Page {auditPage + 1}{auditData?.total ? ` of ${Math.ceil(auditData.total / 50)}` : ''}
                                                        </span>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            disabled={!auditData?.hasMore}
                                                            onClick={() => setAuditPage(p => p + 1)}
                                                            className="gap-1 text-xs"
                                                        >
                                                            Next <ChevronRight className="h-3 w-3" />
                                                        </Button>
                                                    </div>
                                                </>
                                            ) : (
                                                <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 dark:border-gray-800 rounded-lg">No audit logs found.</p>
                                            )}
                                        </div>
                                    )}
                                    <DialogFooter className="mt-4">
                                        <Button variant="outline" onClick={() => setIsSettingsOpen(false)}>Close</Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        )}
                    </div>
                </div>

                {/* Analytics Summary */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-gray-500">Seat Usage</CardTitle>
                            <Users className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{isUnlimited ? "Unlimited" : `${usedSeats} / ${effectivePurchasedSeats}`}</div>
                            <p className="text-xs text-green-500 mt-1">
                                {isUnlimited ? "Creator / Admin Unlimited Access" : "Based on active subscription units"}
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-gray-500">Active Notes</CardTitle>
                            <Activity className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{isAnalyticsLoading ? "..." : (analytics?.activeNotes ?? 0)}</div>
                            <p className="text-xs text-gray-500 mt-1">Across all team members</p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-gray-500">Storage Used</CardTitle>
                            <BarChart className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {isAnalyticsLoading ? "..." : (analytics?.storageBytes ? (analytics.storageBytes / (1024 * 1024)).toFixed(2) : "0")} MB
                            </div>
                            <p className="text-xs text-gray-500 mt-1">Estimated raw text size</p>
                        </CardContent>
                    </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
                    {/* Activity Chart */}
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle>Team Activity</CardTitle>
                            <CardDescription>Notes created over the last 14 days.</CardDescription>
                        </CardHeader>
                        <CardContent className="h-[300px]">
                            {isActivityLoading ? (
                                <div className="flex items-center justify-center h-full">
                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                                </div>
                            ) : activity && activity.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={activity}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="date" tickFormatter={(val) => val.substring(5)} fontSize={12} />
                                        <YAxis allowDecimals={false} fontSize={12} />
                                        <Tooltip labelFormatter={(val) => `Date: ${val}`} />
                                        <Line type="monotone" dataKey="notesCount" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Notes" />
                                    </LineChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="flex bg-gray-50 dark:bg-gray-800/50 rounded-lg items-center justify-center h-full text-gray-500 border border-dashed border-gray-200 dark:border-gray-700">No activity data yet</div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Top Contributors */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Top Contributors</CardTitle>
                            <CardDescription>Most active members by note count.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                {contributors && contributors.length > 0 ? contributors.map((c, i) => (
                                    <div key={c.user_id} className="flex items-center gap-3">
                                        <div className="font-bold text-gray-400 w-4 text-right">{i + 1}</div>
                                        <Avatar className="h-8 w-8">
                                            <AvatarImage src={c.avatar_url || ""} />
                                            <AvatarFallback>{(c.display_name || "U").substring(0, 2).toUpperCase()}</AvatarFallback>
                                        </Avatar>
                                        <div className="flex-1 overflow-hidden">
                                            <p className="text-sm font-medium truncate">{c.display_name || "User"}</p>
                                        </div>
                                        <div className="text-sm font-semibold">{c.notesCount} <span className="text-xs font-normal text-gray-500">notes</span></div>
                                    </div>
                                )) : (
                                    <p className="text-sm text-gray-500">No contributors yet.</p>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Members List */}
                <Card>
                    <CardHeader>
                        <CardTitle>Team Members</CardTitle>
                        <CardDescription>
                            Manage access and roles for your organization.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="divide-y divide-gray-100 dark:divide-gray-800">
                            {members && members.length > 0 ? members.map((member) => (
                                <div key={member.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-center gap-4">
                                        <Avatar>
                                            <AvatarImage src={member.profiles?.avatar_url || ""} />
                                            <AvatarFallback>{(member.profiles?.display_name || "User").substring(0, 2).toUpperCase()}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <h4 className="font-semibold text-sm">
                                                {member.profiles?.display_name || "Invited User"} {member.user_id === user?.id && "(You)"}
                                            </h4>
                                            <p className="text-sm text-gray-500 truncate w-[200px] sm:w-auto">User ID: {member.user_id}</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                                        {member.role === 'owner' ? (
                                            <span className="text-xs px-2 py-1 uppercase rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 font-semibold tracking-wide">
                                                Owner
                                            </span>
                                        ) : isOwnerOrAdmin && member.user_id !== user?.id ? (
                                            <select
                                                value={member.role}
                                                disabled={updateRole.isPending}
                                                onChange={async (e) => {
                                                    try {
                                                        await updateRole.mutateAsync({ teamId: team.id, userId: member.user_id, newRole: e.target.value as TeamRole });
                                                        toast.success("Member role updated");
                                                    } catch (err: unknown) {
                                                        toast.error("Failed to update role: " + (err instanceof Error ? err.message : String(err)));
                                                    }
                                                }}
                                                className="text-xs bg-gray-100 dark:bg-gray-800 border-none rounded px-2 py-1 outline-hidden font-medium cursor-pointer"
                                            >
                                                <option value="admin">ADMIN</option>
                                                <option value="member">MEMBER</option>
                                            </select>
                                        ) : (
                                            <span className="text-xs px-2 py-1 uppercase rounded-full bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 font-medium">
                                                {member.role}
                                            </span>
                                        )}

                                        {currentUserRole === 'owner' && member.user_id !== user?.id && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-8 text-xs text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                disabled={transferOwnership.isPending}
                                                onClick={() => setTransferTarget({ userId: member.user_id, name: member.profiles?.display_name || 'this user' })}
                                            >
                                                <Crown className="h-3 w-3 mr-1" /> Make Owner
                                            </Button>
                                        )}
                                        {isOwnerOrAdmin && member.user_id !== user?.id && member.role !== 'owner' && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                disabled={isRemovingMember}
                                                onClick={() => setRemoveMemberTarget({ userId: member.user_id, name: member.profiles?.display_name || 'this user' })}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )) : (
                                <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400 border border-dashed border-gray-200 dark:border-gray-800 rounded-lg">
                                    <Users className="mx-auto h-8 w-8 mb-2 text-gray-300 dark:text-gray-600" />
                                    <p>No team members found.</p>
                                    <p className="text-xs mt-1">Invite members using the button above, or check your connection.</p>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Base Roles */}
                <Card className="mt-6">
                    <CardHeader>
                        <CardTitle>Base Roles for Your Organization</CardTitle>
                        <CardDescription>
                            Understand the default roles and their access levels.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {[
                                {
                                    role: "Owner",
                                    desc: "Full control: manage billing, transfer ownership, invite or remove any member.",
                                    badgeClass: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                                },
                                {
                                    role: "Admin",
                                    desc: "Can invite and remove members, and change non-owner roles.",
                                    badgeClass: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400"
                                },
                                {
                                    role: "Member",
                                    desc: "Can create personal notes and view shared team content.",
                                    badgeClass: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                                },
                            ].map(({ role, desc, badgeClass }) => (
                                <div key={role} className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50">
                                    <span className={`text-xs px-2 py-1 uppercase rounded-full font-semibold tracking-wide mt-0.5 whitespace-nowrap ${badgeClass}`}>
                                        {role}
                                    </span>
                                    <p className="text-sm text-gray-600 dark:text-gray-400">{desc}</p>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* AlertDialog: Remove Member */}
            <AlertDialog open={!!removeMemberTarget} onOpenChange={(open) => !open && setRemoveMemberTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-destructive">Remove team member?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to remove <strong>{removeMemberTarget?.name}</strong> from the team? They will lose access immediately.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isRemovingMember}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700"
                            disabled={isRemovingMember}
                            onClick={async () => {
                                if (!removeMemberTarget || !team) return;
                                try {
                                    await removeMember({ teamId: team.id, userId: removeMemberTarget.userId });
                                    toast.success("Member removed successfully.");
                                } catch (err: unknown) {
                                    toast.error("Failed to remove member: " + (err instanceof Error ? err.message : String(err)));
                                } finally {
                                    setRemoveMemberTarget(null);
                                }
                            }}
                        >
                            {isRemovingMember ? "Removing..." : "Remove Member"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* AlertDialog: Transfer Ownership */}
            <AlertDialog open={!!transferTarget} onOpenChange={(open) => !open && setTransferTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Transfer team ownership?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to transfer ownership to <strong>{transferTarget?.name}</strong>? You will be demoted to Admin and this cannot be undone by you.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={transferOwnership.isPending}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={transferOwnership.isPending}
                            onClick={async () => {
                                if (!transferTarget || !team) return;
                                try {
                                    await transferOwnership.mutateAsync({ teamId: team.id, newOwnerId: transferTarget.userId });
                                    toast.success("Ownership transferred successfully.");
                                } catch (err: unknown) {
                                    toast.error("Failed to transfer ownership: " + (err instanceof Error ? err.message : String(err)));
                                } finally {
                                    setTransferTarget(null);
                                }
                            }}
                        >
                            {transferOwnership.isPending ? "Transferring..." : "Transfer Ownership"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* AlertDialog: Leave Team */}
            <AlertDialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-destructive">Leave this team?</AlertDialogTitle>
                        <AlertDialogDescription>
                            You will lose access to all team features and shared content. You can only rejoin if an admin invites you again.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isLeavingTeam}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700"
                            disabled={isLeavingTeam}
                            onClick={async () => {
                                if (!team) return;
                                try {
                                    await leaveTeam(team.id);
                                    toast.success("You have left the team.");
                                } catch (err: unknown) {
                                    toast.error(err instanceof Error ? err.message : "Failed to leave team");
                                } finally {
                                    setShowLeaveDialog(false);
                                }
                            }}
                        >
                            {isLeavingTeam ? "Leaving..." : "Leave Team"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
};

export default TeamDashboard;
