/**
 * @vitest-environment jsdom
 *
 * The real functions.invoke shim runs here; only fetch is stubbed. The shim
 * turns a non-2xx answer into `{ message: <raw response body> }`, so a
 * Cloudflare block page reaches invokeAIContent as a whole HTML document.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { invokeAIContent, AI_CONSENT_KEY } from '../aiContentUtils';

const RATE_LIMIT_MESSAGE =
  'Terlalu banyak permintaan dalam waktu singkat. Tunggu sekitar 10 detik, lalu coba lagi.';
const GENERIC_SERVER_MESSAGE = 'Kesalahan pada server AI. Coba lagi sebentar lagi.';
const PLAN_LIMIT_MESSAGE = 'Batas penggunaan AI Anda telah tercapai. Silakan upgrade paket Anda.';

const CLOUDFLARE_1015_PAGE = `<!doctype html>
<html lang="en-US">
<head><title>Access denied | satset.example used Cloudflare to restrict access</title></head>
<body>
<h1><span>Error</span><span>1015</span></h1>
<h2>You are being rate limited</h2>
<p>The owner of this website (satset.example) has banned you temporarily from accessing this website.</p>
</body>
</html>`;

const GENERIC_HTML_PAGE = `<!DOCTYPE html>
<html><head><title>500 Internal Server Error</title></head>
<body><h1>Internal Server Error</h1></body></html>`;

const NOTE = 'Isi catatan yang cukup panjang untuk diproses AI.';

const originalFetch = globalThis.fetch;

function respondWith(body: string, status: number, contentType: string) {
  globalThis.fetch = vi.fn(
    async () => new Response(body, { status, headers: { 'Content-Type': contentType } }),
  ) as typeof fetch;
}

beforeEach(() => {
  localStorage.setItem(AI_CONSENT_KEY, new Date().toISOString());
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  localStorage.removeItem(AI_CONSENT_KEY);
});

describe('invokeAIContent server error messages', () => {
  it('maps a Cloudflare 1015 block page (429) to the rate-limit message', async () => {
    respondWith(CLOUDFLARE_1015_PAGE, 429, 'text/html; charset=UTF-8');

    const result = await invokeAIContent<string>(NOTE, 'title');

    expect(result).toEqual({ error: { error: RATE_LIMIT_MESSAGE } });
    expect(result?.error?.error).not.toContain('<');
  });

  it('hides an HTML error page behind the generic server message', async () => {
    respondWith(GENERIC_HTML_PAGE, 500, 'text/html; charset=UTF-8');

    const result = await invokeAIContent<string>(NOTE, 'title');

    expect(result).toEqual({ error: { error: GENERIC_SERVER_MESSAGE } });
    expect(result?.error?.error).not.toContain('<');
  });

  it('keeps the plan-limit message for the function JSON "Rate limit exceeded" 403', async () => {
    respondWith(
      JSON.stringify({ error: 'Rate limit exceeded: ai_requests has limit of 10' }),
      403,
      'application/json',
    );

    const result = await invokeAIContent<string>(NOTE, 'title');

    expect(result).toEqual({ error: { error: PLAN_LIMIT_MESSAGE, isLimitExceeded: true } });
  });

  it('hides an HTML page returned inside a 200 JSON error field', async () => {
    respondWith(JSON.stringify({ error: GENERIC_HTML_PAGE }), 200, 'application/json');

    const result = await invokeAIContent<string>(NOTE, 'title');

    expect(result).toEqual({ error: { error: GENERIC_SERVER_MESSAGE } });
    expect(result?.error?.error).not.toContain('<');
  });

  it('keeps a plain-text server error readable', async () => {
    respondWith('Upstream timeout', 502, 'text/plain');

    const result = await invokeAIContent<string>(NOTE, 'title');

    expect(result).toEqual({ error: { error: 'Kesalahan pada server AI: Upstream timeout' } });
  });
});
