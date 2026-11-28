// Auth and realtime shapes the app reads. The API client returns untyped JSON, so these
// list only the members the code uses.

export interface UserMetadata {
  avatar_url?: string;
  picture?: string;
  display_name?: string;
  name?: string;
  full_name?: string;
}

export interface User {
  id: string;
  email?: string;
  email_confirmed_at?: string;
  user_metadata?: UserMetadata;
}

export interface Session {
  user: User;
}

export interface RealtimeChannel {
  unsubscribe(): Promise<unknown>;
}

export interface RealtimePostgresChangesPayload<T> {
  new: Partial<T> & { id?: string };
  old: Partial<T> & { id?: string };
}

/** A row written to onboarding_surveys; the server fills id and created_at. */
export interface OnboardingSurveyInsert {
  user_id: string;
  user_role?: string | null;
  user_role_other?: string | null;
  usage_goal?: string[] | null;
  usage_goal_other?: string | null;
  experience_level?: string | null;
  discovery_source?: string | null;
  discovery_source_other?: string | null;
  survey_version: number;
  skipped: boolean;
}
