/**
 * Extracts a user-friendly error message from an `api.functions.invoke()`
 * (Pages Function) error.
 *
 * If the error carries a Response in `error.context`, the `{ error }` field of
 * its JSON body wins; otherwise `error.message` (for Error instances) or the
 * fallback message is returned.
 */
export async function getFunctionError(error: unknown, fallbackMessage: string): Promise<string> {
  try {
    // The api-js client puts the Response object in `error.context`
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
