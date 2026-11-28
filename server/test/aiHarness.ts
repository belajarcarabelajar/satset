// Shared harness for the generate-ai-content tests. The Anthropic API is the system
// boundary: only `fetch` is stubbed, so the real handler, the real SDK, and a real
// SQLite schema run.
import type { Database } from "bun:sqlite";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";
import { d1FromSqlite } from "./d1Sqlite";
import { signTestToken } from "./token";

export const SECRET = "test";
export const USER_ID = "user-ai-id";
export const EMAIL = "ai@example.com";
export const API_KEY = "test-anthropic-key";
export const MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const NOTE = "Rapat mingguan tim produk hari Senin membahas jadwal rilis dan pembagian tugas.";

/** The parts of the Messages API request body these tests read. */
export interface SentBody {
  model: string;
  max_tokens: number;
  output_config: {
    effort?: string;
    format?: { type: string; schema: { properties: { labels: { type: string } }; additionalProperties: boolean } };
  };
  messages: { role: string; content: string }[];
}

export interface Captured {
  url: string;
  headers: Headers;
  body: SentBody;
}

export function lastMessage(call: Captured): { role: string; content: string } {
  const last = call.body.messages.at(-1);
  if (!last) throw new Error("request had no messages");
  return last;
}

export function sentFormat(call: Captured): NonNullable<SentBody["output_config"]["format"]> {
  const format = call.body.output_config.format;
  if (!format) throw new Error("request had no output format");
  return format;
}

export type Reply = { status?: number; json: Record<string, unknown> };

export interface Tokens {
  input_tokens: number;
  output_tokens: number;
}

export function message(text: string, stopReason = "end_turn", tokens: Tokens = { input_tokens: 40, output_tokens: 12 }): Reply {
  return {
    json: {
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-haiku-5-5",
      // Thinking is on by default for Haiku 5.5, so the text block is not first.
      content: [
        { type: "thinking", thinking: "", signature: "sig" },
        { type: "text", text },
      ],
      stop_reason: stopReason,
      stop_sequence: null,
      usage: tokens,
    },
  };
}

export function stubAnthropic(reply: Reply): Captured[] {
  const calls: Captured[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push({ url: request.url, headers: request.headers, body: JSON.parse(await request.text()) });
    return Response.json(reply.json, { status: reply.status ?? 200 });
  }) as unknown as typeof fetch;
  return calls;
}

export async function callAi(
  sqlite: Database,
  body: Record<string, unknown>,
  env: Record<string, unknown> = {},
  userId = USER_ID,
): Promise<Response> {
  return await callFunction("generate-ai-content", sqlite, body, env, userId);
}

/** Calls one /api/functions route as a signed-in user, with the Anthropic key set unless env overrides it. */
export async function callFunction(
  fnName: string,
  sqlite: Database,
  body: Record<string, unknown>,
  env: Record<string, unknown> = {},
  userId = USER_ID,
): Promise<Response> {
  const token = await signTestToken({ sub: userId, email: EMAIL }, SECRET);
  const request = new Request(`https://satset.test/api/functions/${fnName}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
  return await handler({
    request,
    env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ANTHROPIC_API_KEY: API_KEY, ...env },
  });
}

/**
 * Calls one /api/functions route as a signed-in user with a multipart body; without a form
 * the body is `{}` as JSON, the shape an old or broken client would send.
 */
export async function callMultipart(
  fnName: string,
  sqlite: Database,
  form: FormData | null,
  env: Record<string, unknown> = {},
  userId = USER_ID,
): Promise<Response> {
  const token = await signTestToken({ sub: userId, email: EMAIL }, SECRET);
  // No Content-Type for a FormData body, so Request writes the multipart boundary itself.
  const request = new Request(`https://satset.test/api/functions/${fnName}`, {
    method: "POST",
    headers: form ? { Authorization: `Bearer ${token}` } : { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: form ?? "{}",
  });
  const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
  return await handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...env } });
}

/**
 * Calls one /api/functions route as a signed-in user with a request the test builds itself,
 * for cases a real client body cannot cheaply produce (a forged Content-Length header).
 */
export async function callRequest(
  fnName: string,
  sqlite: Database,
  build: (url: string, token: string) => Request,
  env: Record<string, unknown> = {},
  userId = USER_ID,
): Promise<Response> {
  const token = await signTestToken({ sub: userId, email: EMAIL }, SECRET);
  const request = build(`https://satset.test/api/functions/${fnName}`, token);
  const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
  return await handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...env } });
}

export function usage(sqlite: Database, metric: string, userId = USER_ID): number | null {
  const row = sqlite
    .query("SELECT usage_count FROM user_usage WHERE user_id = ? AND metric_name = ?")
    .get(userId, metric) as { usage_count: number } | null;
  return row?.usage_count ?? null;
}
