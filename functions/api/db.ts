import { type AuthUser, getUser, MissingSecretError, misconfigured } from "../../server/auth/jwt";
import { isCreator } from "../../server/billing/plan";
import type { DbPort } from "../../server/db/port";
import { handleDb } from "../../server/policy/gateway";
import type { DbRequest } from "../../server/policy/types";

interface Env {
  DB: DbPort;
  JWT_SECRET?: string;
  /** Account with Team limits and no quotas; unset means no creator. */
  CREATOR_USER_ID?: string;
}

function json(status: number, body: unknown, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}

const MAX_BODY_BYTES = 10 * 1024 * 1024;

function tooLarge(): Response {
  return json(413, { error: "Request body too large", code: "payload_too_large" });
}

// Thin wrapper: authentication here, every table and RPC rule in server/policy.
export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  if (!env.DB) {
    return json(500, { error: "Database binding 'DB' is missing.", code: "misconfigured" });
  }

  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY_BYTES) return tooLarge();

  let user: AuthUser | null;
  try {
    user = await getUser(request, env);
  } catch (error: unknown) {
    if (error instanceof MissingSecretError) return misconfigured();
    throw error;
  }

  let body: unknown;
  try {
    const text = await request.text();
    // A chunked request carries no Content-Length. One UTF-16 unit is at least one byte.
    if (text.length > MAX_BODY_BYTES) return tooLarge();
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return json(400, { error: "Invalid request body", code: "bad_request" });
  }

  const result = await handleDb(
    body as DbRequest,
    user ? { id: user.id, creator: isCreator(user.id, env.CREATOR_USER_ID) } : null,
    env.DB,
  );
  const headers: Record<string, string> = {};
  if (result.count !== undefined) {
    headers["X-Total-Count"] = String(result.count);
    // Lets a cross-origin caller read the header; same-origin requests ignore it.
    headers["Access-Control-Expose-Headers"] = "X-Total-Count";
  }
  return json(result.status, result.body, headers);
};
