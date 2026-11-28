/**
 * @vitest-environment jsdom
 *
 * The real functions.invoke shim runs here; only fetch is stubbed. The shim
 * turns a non-2xx answer into `{ message: <raw response body> }`, so the
 * server's JSON error body reaches invokeAIContent as a string.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { invokeAIContent, AI_CONSENT_KEY } from '../aiContentUtils';

const UNCONFIGURED_MESSAGE = 'Fitur AI sedang tidak aktif di server. Coba lagi nanti.';
const FAILED_MESSAGE = 'Layanan AI gagal memproses catatan ini. Coba lagi sebentar lagi.';
const BUDGET_MESSAGE = 'Kuota AI Satset bulan ini sudah habis. Fitur AI aktif lagi awal bulan depan.';

const NOTE = 'Isi catatan yang cukup panjang untuk diproses AI.';

const originalFetch = globalThis.fetch;

function respondJson(body: Record<string, unknown>, status: number) {
  globalThis.fetch = vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  ) as typeof fetch;
}

beforeEach(() => {
  localStorage.setItem(AI_CONSENT_KEY, new Date().toISOString());
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  localStorage.removeItem(AI_CONSENT_KEY);
});

describe('invokeAIContent maps the Claude endpoint error codes', () => {
  it('shows a readable message when the server has no AI key (503 ai_unconfigured)', async () => {
    respondJson({ error: 'AI service is not configured', code: 'ai_unconfigured' }, 503);

    const result = await invokeAIContent<string>(NOTE, 'title');

    expect(result).toEqual({ error: { error: UNCONFIGURED_MESSAGE } });
  });

  it('shows a readable message when the AI call fails (502 ai_failed)', async () => {
    respondJson({ error: 'AI provider request failed', code: 'ai_failed' }, 502);

    const result = await invokeAIContent<string[]>(NOTE, 'labels');

    expect(result).toEqual({ error: { error: FAILED_MESSAGE } });
  });

  it('says the monthly AI budget is used up (503 ai_budget_exhausted)', async () => {
    respondJson({ error: 'AI monthly budget reached', code: 'ai_budget_exhausted' }, 503);

    const result = await invokeAIContent<string>(NOTE, 'writing_assistant');

    expect(result).toEqual({ error: { error: BUDGET_MESSAGE } });
  });

  it('never names the old provider in an error', async () => {
    respondJson({ error: 'AI service configuration missing' }, 200);

    const result = await invokeAIContent<string>(NOTE, 'summarizer');

    expect(result?.error?.error).toBe(UNCONFIGURED_MESSAGE);
    expect(result?.error?.error).not.toMatch(/cerebras/i);
  });
});
