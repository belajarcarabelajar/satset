// The one typed boundary between server rows and UI code: a query result
// is checked against a zod schema before any component sees it.
import type { z } from 'zod';

export type Selected<T> = { ok: true; data: T } | { ok: false; error: string };

export async function select<T>(
  schema: z.ZodType<T>,
  query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<Selected<T>> {
  const { data, error } = await query;
  if (error) return { ok: false, error: error.message };
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid data' };
  }
  return { ok: true, data: parsed.data };
}
