import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { teamApi } from "@/api/teamApi";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { usePlanStatus } from "@/hooks/usePlanStatus";
import { queryKeys } from "@/lib/queryKeys";
import type { TeamRole, Team, TeamMember } from '@/types/team';

export type { TeamRole, Team, TeamMember };

export function useTeam(options?: { purchasedSeats?: number }) {
    const { user } = useSupabaseAuth();
    const { isCreatorBypass, isTeam } = useSubscription();
    const { creatorTeamIds } = usePlanStatus();
    const queryClient = useQueryClient();

    // Fetch the team the current user has access to.
    // Two-step lookup: first check team_members (for invited members),
    // then fall back to teams.owner_id (for team creators who may not
    // have a team_members row yet).
    const { data: team, isLoading: isTeamLoading } = useQuery({
        queryKey: queryKeys.team.detail(user?.id),
        queryFn: async (): Promise<Team | null> => {
            if (!user) return null;

            // First check if the user belongs to a team
            const { data: memberData, error: memberError } = await teamApi.getTeamMemberByUser(user.id);

            if (memberError) {
                // eslint-disable-next-line no-console
                console.error("Error fetching team member data:", memberError);
            }

            let teamIdToFetch = memberData?.team_id;

            // If not found in team_members, check if they are the direct owner of any team
            if (!teamIdToFetch) {
                const { data: ownedTeam, error: ownedError } = await teamApi.getOwnedTeam(user.id);
                
                if (ownedError) {
                    // eslint-disable-next-line no-console
                    console.error("Error fetching owned team:", ownedError);
                }
                if (ownedTeam) {
                    teamIdToFetch = ownedTeam.id;
                }
            }

            if (!teamIdToFetch) return null;

            // Fetch actual team returning data
            const { data: teamData, error: teamError } = await teamApi.getTeamById(teamIdToFetch);

            if (teamError) throw teamError;
            return teamData as Team;
        },
        enabled: !!user,
        staleTime: 2 * 60 * 1000,
    });

    // Fetch members of the active team
    const { data: members, isLoading: isMembersLoading } = useQuery({
        queryKey: queryKeys.team.members(team?.id),
        queryFn: async (): Promise<TeamMember[]> => {
            if (!team) return [];
            
            const { data, error } = await teamApi.getTeamMembers(team.id);

            if (error) throw error;
            return data as unknown as TeamMember[];
        },
        enabled: !!team,
        staleTime: 2 * 60 * 1000,
    });

    // Create a new team
    const createTeamMutation = useMutation({
        mutationFn: async (name: string) => {
            if (!user) throw new Error("Not authenticated");
            
            const { data, error } = await teamApi.createTeamRpc(name);
                
            if (error) throw error;

            return data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.all });
        },
    });

    // Update team
    const updateTeamMutation = useMutation({
        mutationFn: async ({ teamId, name }: { teamId: string, name: string }) => {
            const { data, error } = await teamApi.updateTeamName(teamId, name);
                
            if (error) throw error;
            return data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.all });
        },
    });

    // Remove member
    const removeMemberMutation = useMutation({
        mutationFn: async ({ teamId, userId }: { teamId: string, userId: string }) => {
            // Protect: cannot remove the team owner
            const { data: teamData } = await teamApi.getTeamById(teamId);
            if (teamData?.owner_id === userId) {
                throw new Error("Cannot remove the team owner. Transfer ownership first.");
            }

            const { error } = await teamApi.removeTeamMember(teamId, userId);
                
            if (error) throw error;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.members(variables.teamId) });
        },
    });

    // Derive current user's role from team ownership or membership record.
    // Memoized because it's used in multiple permission checks downstream.
    const currentUserRole = useMemo(() => {
        if (team?.owner_id === user?.id) return "owner";
        const memberRecord = members?.find(m => m.user_id === user?.id);
        return memberRecord?.role || null;
    }, [team, members, user]);

    // Invite member via RPC
    const inviteMemberMutation = useMutation({
        mutationFn: async ({ teamId, email, role = "member" }: { teamId: string, email: string, role?: TeamRole }) => {
            const isCreatorTeam = creatorTeamIds.includes(teamId);
            const isOwnerOrAdmin = currentUserRole === 'owner' || currentUserRole === 'admin';
            const isUnlimited = isCreatorBypass || isCreatorTeam || (isTeam && isOwnerOrAdmin);

            // Check seat limit before inviting — enforced here (client-side)
            // as a UX guard; the server also enforces it via RPC.
            if (options?.purchasedSeats && !isUnlimited) {
                const { count } = await teamApi.getTeamMembersCount(teamId);
                if (count !== null && count >= options.purchasedSeats) {
                    throw new Error("All seats are in use. Please purchase more seats to invite additional members.");
                }
            }

            const { data, error } = await teamApi.inviteUserToTeam(email, teamId, role as 'member' | 'editor', isUnlimited);
            if (error) throw new Error(error.message);
            return data;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.members(variables.teamId) });
        },
    });

    // Leave team (self-remove, non-owners only)
    const leaveTeamMutation = useMutation({
        mutationFn: async (teamId: string) => {
            if (!user) throw new Error("Not authenticated");
            if (team?.owner_id === user.id) {
                throw new Error("Team owner cannot leave. Transfer ownership first.");
            }
            const { error } = await teamApi.removeTeamMember(teamId, user.id);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.all });
            queryClient.invalidateQueries({ queryKey: ['team_members'] });
        },
    });

    return {
        team,
        members,
        isLoading: isTeamLoading || isMembersLoading,
        currentUserRole,
        isOwnerOrAdmin: currentUserRole === "owner" || currentUserRole === "admin",
        
        createTeam: createTeamMutation.mutateAsync,
        isCreatingTeam: createTeamMutation.isPending,
        
        updateTeam: updateTeamMutation.mutateAsync,
        isUpdatingTeam: updateTeamMutation.isPending,
        
        inviteMember: inviteMemberMutation.mutateAsync,
        isInviting: inviteMemberMutation.isPending,
        
        removeMember: removeMemberMutation.mutateAsync,
        isRemovingMember: removeMemberMutation.isPending,

        leaveTeam: leaveTeamMutation.mutateAsync,
        isLeavingTeam: leaveTeamMutation.isPending,
    };
}

export function useTeamAnalytics(teamId?: string) {
    return useQuery({
        queryKey: queryKeys.team.analytics(teamId),
        queryFn: async () => {
            if (!teamId) return null;
            const { data, error } = await teamApi.getTeamAnalytics(teamId);
            if (error) throw error;
            return data as { totalMembers: number; activeNotes: number; storageBytes: number; purchasedSeats?: number };
        },
        enabled: !!teamId,
        staleTime: 2 * 60 * 1000,
    });
}

export function useTeamActivity(teamId?: string) {
    return useQuery({
        queryKey: queryKeys.team.activity(teamId),
        queryFn: async () => {
            if (!teamId) return null;
            const { data, error } = await teamApi.getTeamActivity(teamId);
            if (error) throw error;
            return data as { date: string; notesCount: number }[];
        },
        enabled: !!teamId,
        staleTime: 2 * 60 * 1000,
    });
}

export function useTeamContributors(teamId?: string) {
    return useQuery({
        queryKey: queryKeys.team.contributors(teamId),
        queryFn: async () => {
            if (!teamId) return null;
            const { data, error } = await teamApi.getTeamContributors(teamId);
            if (error) throw error;
            return data as { user_id: string; display_name: string; avatar_url: string; notesCount: number }[];
        },
        enabled: !!teamId,
        staleTime: 2 * 60 * 1000,
    });
}

export function useUpdateTeamRole() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ teamId, userId, newRole }: { teamId: string; userId: string; newRole: TeamRole }) => {
            const { data, error } = await teamApi.updateTeamMemberRole(userId, teamId, newRole as 'member' | 'editor');
            if (error) throw new Error(error.message);
            return data;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.members(variables.teamId) });
        }
    });
}

export function useTransferTeamOwnership() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ teamId, newOwnerId }: { teamId: string; newOwnerId: string }) => {
            const { data, error } = await teamApi.transferTeamOwnership(teamId, newOwnerId);
            if (error) throw new Error(error.message);
            return data;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: queryKeys.team.detail(variables.teamId) });
            queryClient.invalidateQueries({ queryKey: queryKeys.team.members(variables.teamId) });
            queryClient.invalidateQueries({ queryKey: queryKeys.team.all }); // to be safe
        }
    });
}

export function useTeamAuditLogs(teamId?: string, page: number = 0) {
    const PAGE_SIZE = 50;
    return useQuery({
        queryKey: queryKeys.team.auditLogs(teamId, page),
        queryFn: async () => {
            if (!teamId) return { logs: [], hasMore: false };
            const from = page * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;
            const { data, error, count } = await teamApi.getTeamAuditLogs(teamId, from, to);
                
            if (error) throw new Error(error.message);
            return { logs: data, hasMore: count ? from + PAGE_SIZE < count : false, total: count };
        },
        enabled: !!teamId,
        staleTime: 2 * 60 * 1000,
    });
}


