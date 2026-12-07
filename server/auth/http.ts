// Only the error name is logged: a body parse error message can quote the request body,
// which holds the password.
export function internalError(route: string, error: unknown, headers: Record<string, string> = {}): Response {
  console.log(`[api/auth] ${route} failed:`, error instanceof Error ? error.name : typeof error);
  return new Response(JSON.stringify({ error: "Internal error", code: "internal" }), {
    status: 500,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// Destructuring a JSON null throws, which used to surface as a 500; a body that is not an
// object counts as one with no fields so the missing-field 400 answers it.
export function jsonObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export const invalidToken = (): Response => jsonResponse(400, { error: "Invalid or expired link", code: "invalid_token" });

export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

export function badRequest(error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status: 400,
    headers: { "Content-Type": "application/json" }
  });
}
