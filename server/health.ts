/** The smallest D1 surface the probe needs, so a test can pass any port. */
export interface HealthDb {
  prepare(sql: string): { first(): Promise<unknown> };
}

function answer(status: number, ok: boolean): Response {
  return new Response(JSON.stringify({ ok }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** 200 {ok: true} when D1 answers SELECT 1, else 503 {ok: false} with no error text, since the endpoint is public. */
export async function health(db: HealthDb): Promise<Response> {
  try {
    await db.prepare("SELECT 1").first();
    return answer(200, true);
  } catch {
    return answer(503, false);
  }
}
