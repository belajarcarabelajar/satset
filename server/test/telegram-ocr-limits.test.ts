// Telegram photos are read inside the webhook request, so the Claude call has its own limits
// (plan 2026-11-10-satset-mock-routes AC-5: 20 s timeout, no retry). Only `fetch` is stubbed;
// the real SDK applies the timeout and the retry policy.
import { afterEach, describe, expect, it } from "bun:test";
import { extractTextWithClaude } from "../ai/ocr";
import { TELEGRAM_OCR_LIMITS } from "../telegram/bot";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** A provider that never answers; the request ends only when the SDK aborts it. */
function stubHangingProvider(): { calls: number } {
  const seen = { calls: 0 };
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    seen.calls += 1;
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  }) as typeof fetch;
  return seen;
}

describe("Telegram photo OCR limits", () => {
  it("uses a 20 second timeout and no retry", () => {
    expect(TELEGRAM_OCR_LIMITS).toEqual({ timeoutMs: 20_000, maxRetries: 0 });
  });

  it("gives up after the timeout with a single request when retries are 0", async () => {
    const seen = stubHangingProvider();
    const started = Date.now();

    await expect(extractTextWithClaude("test-key", "aGVsbG8=", "image/png", { timeoutMs: 50, maxRetries: 0 })).rejects.toThrow();

    expect(seen.calls).toBe(1);
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("retries once when maxRetries is 1, so the request count above is not a stub artifact", async () => {
    const seen = stubHangingProvider();

    await expect(extractTextWithClaude("test-key", "aGVsbG8=", "image/png", { timeoutMs: 50, maxRetries: 1 })).rejects.toThrow();

    expect(seen.calls).toBe(2);
  });
});
