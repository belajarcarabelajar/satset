export type TeamRole = "owner" | "admin" | "member";

export interface Team {
    id: string;
    name: string;
    owner_id: string;
    created_at: string;
}

export interface TeamMember {
    id: string;
    team_id: string;
    user_id: string;
    role: TeamRole;
    created_at: string;
    profiles?: {
        display_name: string | null;
        avatar_url: string | null;
    } | null;
}
