import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { select } from '../select';

const profileSchema = z.object({ id: z.string(), full_name: z.string() });

describe('select', () => {
  it('returns a row that matches the schema as ok with the parsed data', async () => {
    const result = await select(
      profileSchema,
      Promise.resolve({ data: { id: 'u1', full_name: 'Ana', extra: 1 }, error: null }),
    );
    expect(result).toEqual({ ok: true, data: { id: 'u1', full_name: 'Ana' } });
  });

  it('returns a query error as not ok with the server message', async () => {
    const result = await select(
      profileSchema,
      Promise.resolve({ data: null, error: { message: 'permission denied' } }),
    );
    expect(result).toEqual({ ok: false, error: 'permission denied' });
  });

  it('returns a row that fails the schema as not ok with the zod issue message', async () => {
    const result = await select(
      profileSchema,
      Promise.resolve({ data: { id: 'u1', full_name: 42 }, error: null }),
    );
    expect(result).toEqual({ ok: false, error: 'Invalid input: expected string, received number' });
  });
});
