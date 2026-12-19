import { handleSync } from "../../../server/sync/api";
import type { DbPort } from "../../../server/db/port";

interface Env {
  DB: DbPort;
  /** Account with Team limits and no quotas; unset means no creator. */
  CREATOR_USER_ID?: string;
}

// The client is an Obsidian plugin (requestUrl, not a browser fetch): no CORS headers and no preflight.
// handleSync answers 405 with Allow: GET to every other method.
export const onRequest: PagesFunction<Env> = ({ request, env }) => handleSync(request, { DB: env.DB, CREATOR_USER_ID: env.CREATOR_USER_ID });
