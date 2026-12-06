import { type AuthUser, getUser, MissingSecretError, misconfigured } from "../../../server/auth/jwt";
import { handleStorage, withNosniff } from "../../../server/storage/handler";

interface Env {
  DB: D1Database;
  JWT_SECRET?: string;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  // GET is public (images load through <img src>), so only writes need the token.
  let actor: AuthUser | null = null;
  if (request.method !== "GET") {
    try {
      actor = await getUser(request, env);
    } catch (error: unknown) {
      if (error instanceof MissingSecretError) return withNosniff(misconfigured());
      throw error;
    }
  }

  return handleStorage(request, actor, env.DB, env.JWT_SECRET);
};
