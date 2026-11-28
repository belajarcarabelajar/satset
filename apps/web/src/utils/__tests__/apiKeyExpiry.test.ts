// The server rejects an expiry more than 90 days ahead, so the client must add exact days, not
// calendar days: in a DST zone, local setDate across a clock change yields 90 days plus an hour.
process.env.TZ = 'America/New_York';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createExpiryDate } from '../apiKeyUtils';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('createExpiryDate across a DST change (TZ=America/New_York)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is exactly 90 days of milliseconds when the window spans the end of DST', () => {
    const now = new Date('2026-10-01T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);

    expect(Date.parse(createExpiryDate(90)) - now.getTime()).toBe(90 * DAY_MS);
  });

  it('is exactly 90 days of milliseconds when the window spans the start of DST', () => {
    const now = new Date('2027-01-15T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);

    expect(Date.parse(createExpiryDate(90)) - now.getTime()).toBe(90 * DAY_MS);
  });
});
