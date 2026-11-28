/**
 * Extracts a user-friendly error message from a Supabase Edge Function error.
 *
 * Supabase `functions.invoke()` wraps the body in `error.context` when the
 * function returns a non-2xx status.  The actual JSON payload lives inside
 * `context.json()` (or `context.text()`).
 */
export async function getSupabaseFunctionError(error: unknown, fallbackMessage: string): Promise<string> {
  try {
    // The supabase-js client puts the Response object in `error.context`
    const err = error as Record<string, unknown> | null | undefined;
    const context = err?.context as { json?: () => Promise<{ error?: string }> } | undefined;
    if (context && typeof context.json === 'function') {
      const body = await context.json();
      if (body?.error) {
        return body.error;
      }
    }
  } catch {
    // json() parsing failed — fall through
  }

  // Fallback: if the error itself has a `.message`
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallbackMessage;
}

/**
 * The `code` of a /api/functions error. The client shim returns a plain `{ message }` object
 * (not an Error) whose message is the response's JSON body.
 */
export const functionErrorCode = (error: unknown): string | null => {
  const message = typeof error === 'object' && error !== null ? (error as { message?: unknown }).message : undefined;
  if (typeof message !== 'string') return null;
  try {
    const body: unknown = JSON.parse(message);
    return typeof body === 'object' && body !== null && typeof (body as { code?: unknown }).code === 'string'
      ? (body as { code: string }).code
      : null;
  } catch {
    return null;
  }
};
