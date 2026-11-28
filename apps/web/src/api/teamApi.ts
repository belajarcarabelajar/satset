import { supabase } from "./client";

export const teamApi = {
  // ─── Complex Mutations & Business Logic (RPC Wrappers) ──────────
  async inviteUserToTeam(email: string, teamId: string, role: 'member' | 'editor', isCreator: boolean = false) {
    return await supabase.rpc("invite_user_to_team", {
      p_email: email,
      p_team_id: teamId,
      p_role: role,
      p_is_creator: isCreator,
    });
  },

  async getTeamAnalytics(teamId: string) {
    return await supabase.rpc("get_team_analytics", { p_team_id: teamId });
  },

  async getTeamActivity(teamId: string) {
    return await supabase.rpc("get_team_activity", { p_team_id: teamId });
  },

  async getTeamContributors(teamId: string) {
    return await supabase.rpc("get_team_contributors", { p_team_id: teamId });
  },

  async updateTeamMemberRole(memberId: string, teamId: string, role: 'member' | 'editor') {
    return await supabase.rpc("update_team_member_role", {
      p_user_id: memberId,
      p_team_id: teamId,
      p_new_role: role,
    });
  },

  async transferTeamOwnership(teamId: string, newOwnerId: string) {
    return await supabase.rpc("transfer_team_ownership", {
      p_team_id: teamId,
      p_new_owner_id: newOwnerId,
    });
  },

  async createTeamRpc(name: string) {
    return await supabase.rpc("create_team", { p_name: name });
  },

  // ─── Simple CRUD & Reads (Direct DB Access) ───────────────────
  // Used for GET operations and simple insert/update/delete handled by RLS
  async getTeamMemberByUser(userId: string) {
    return await supabase
      .from("team_members")
      .select("team_id")
      .eq("user_id", userId)
      .maybeSingle();
  },

  async getOwnedTeam(userId: string) {
    return await supabase
      .from("teams")
      .select("id")
      .eq("owner_id", userId)
      .maybeSingle();
  },

  async getTeamById(teamId: string) {
    return await supabase
      .from("teams")
      .select("*")
      .eq("id", teamId)
      .single();
  },

  async getTeamMembers(teamId: string) {
    return await supabase.rpc("get_team_members_with_profiles", { p_team_id: teamId });
  },

  async updateTeamName(teamId: string, name: string) {
    return await supabase
      .from("teams")
      .update({ name })
      .eq("id", teamId)
      .select()
      .single();
  },

  async removeTeamMember(teamId: string, userId: string) {
    return await supabase
      .from("team_members")
      .delete()
      .eq("team_id", teamId)
      .eq("user_id", userId);
  },

  async getTeamMembersCount(teamId: string) {
    return await supabase
      .from("team_members")
      .select("*", { count: "exact", head: true })
      .eq("team_id", teamId);
  },

  async getTeamAuditLogs(teamId: string, from: number, to: number) {
    return await supabase
      .from("team_audit_logs")
      .select(`
        id, actor_id, action, target_user_id, details, created_at
      `, { count: "exact" })
      .eq("team_id", teamId)
      .order("created_at", { ascending: false })
      .range(from, to);
  },
};
