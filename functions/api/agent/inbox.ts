import { handleAgentInbox } from "../../../server/agent/inbox";
import type { DbPort } from "../../../server/db/port";

interface Env {
  DB: DbPort;
  /** Account with Team limits and no quotas; unset means no creator. */
  CREATOR_USER_ID?: string;
}

const handle = (request: Request, env: Env) => handleAgentInbox(request, { DB: env.DB, CREATOR_USER_ID: env.CREATOR_USER_ID });

export const onRequestPost: PagesFunction<Env> = ({ request, env }) => handle(request, env);

// The clients are a CLI and an MCP server, not browsers: no CORS headers and no preflight.
export const onRequest: PagesFunction<Env> = ({ request, env }) =>
  request.method === "POST"
    ? handle(request, env)
    : Response.json({ error: "method_not_allowed", code: "method_not_allowed" }, { status: 405, headers: { Allow: "POST" } });
