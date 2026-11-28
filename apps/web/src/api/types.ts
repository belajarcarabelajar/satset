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
