import { describe, it, expect, vi, beforeEach } from 'vitest';

const ranges: Array<[number, number]> = [];
let pages: Array<{ data: unknown[] | null; error: { message: string } | null }> = [];

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order']) {
    chain[method] = () => chain;
  }
  chain.range = (from: number, to: number) => {
    ranges.push([from, to]);
    const page = pages.shift() ?? { data: [], error: null };
    return Promise.resolve(page);
  };
  return { supabase: { from: () => chain } };
});

import { notesApi } from '../notesApi';

const rows = (count: number, start: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `note-${start + i}` }));

describe('notesApi.getAllNotesForExport', () => {
  beforeEach(() => {
    ranges.length = 0;
    pages = [];
  });

  it('pages in blocks of 500 until a short page and returns every row', async () => {
    pages = [
      { data: rows(500, 0), error: null },
      { data: rows(120, 500), error: null },
    ];

    const { data, error } = await notesApi.getAllNotesForExport('user-1');

    expect(error).toBeNull();
    expect(data).toHaveLength(620);
    expect(data?.[619]).toEqual({ id: 'note-619' });
    expect(ranges).toEqual([
      [0, 499],
      [500, 999],
    ]);
  });

  it('returns the error of a failed page instead of a partial export', async () => {
    pages = [
      { data: rows(500, 0), error: null },
      { data: null, error: { message: 'boom' } },
    ];

    const { data, error } = await notesApi.getAllNotesForExport('user-1');

    expect(data).toBeNull();
    expect(error).toEqual({ message: 'boom' });
  });
});
