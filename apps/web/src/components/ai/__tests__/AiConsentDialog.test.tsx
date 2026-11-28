import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { invokeAIContent } from '@/utils/aiContentUtils';
import { securityClaims } from '@/content/securityClaims';
import { extractTextFromImage } from '@/utils/imageOCR';
import type { ImageCodec } from '@/utils/imagePrep';

// The storage key is part of the approved plan (Persistent State), so it is written
// out here instead of being imported from the code under test.
const CONSENT_KEY = 'satset-ai-consent-v1';
const AI_URL = '/api/functions/generate-ai-content';
const PHOTO_CONSENT_KEY = 'satset-ai-photo-consent-v1';
const OCR_URL = '/api/functions/process-image';
const NOTE_TEXT = 'Rapat tim jam sembilan pagi membahas rencana rilis.';

type FetchCall = { url: string; init?: RequestInit };

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

let calls: FetchCall[];

const aiCalls = () => calls.filter((c) => c.url === AI_URL);

const consentText = () => screen.queryByText(securityClaims.limits.ai);

beforeEach(() => {
  localStorage.clear();
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return jsonResponse(url === OCR_URL ? { extractedText: 'Teks dari foto' } : { result: 'Rapat rilis' });
    }),
  );
});

afterEach(async () => {
  // Close any dialog a test left open so the next test starts from an empty body.
  const cancel = screen.queryByRole('button', { name: /batal/i });
  if (cancel) {
    await act(async () => {
      fireEvent.click(cancel);
    });
  }
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('AI consent once per device', () => {
  it('does not call the AI provider without consent and shows the consent dialog', async () => {
    let settled = false;
    void invokeAIContent<string>(NOTE_TEXT, 'title').then(() => {
      settled = true;
    });

    expect(await screen.findByText(securityClaims.limits.ai)).not.toBeNull();
    expect(aiCalls()).toHaveLength(0);
    expect(settled).toBe(false);
  });

  it('calls the AI provider after consent and never shows the dialog again on this device', async () => {
    const first = invokeAIContent<string>(NOTE_TEXT, 'title');

    const agree = await screen.findByRole('button', { name: /setuju/i });
    expect(aiCalls()).toHaveLength(0);

    await act(async () => {
      fireEvent.click(agree);
    });

    const firstResult = await first;
    expect(firstResult?.result).toBe('Rapat rilis');
    expect(aiCalls()).toHaveLength(1);
    expect(localStorage.getItem(CONSENT_KEY)).not.toBeNull();
    await waitFor(() => expect(consentText()).toBeNull());

    const second = await invokeAIContent<string>(NOTE_TEXT, 'labels');
    expect(second?.result).toBe('Rapat rilis');
    expect(aiCalls()).toHaveLength(2);
    expect(consentText()).toBeNull();
  });

  it('skips the dialog when this device already consented', async () => {
    localStorage.setItem(CONSENT_KEY, '2026-11-09T00:00:00.000Z');

    const result = await invokeAIContent<string>(NOTE_TEXT, 'summarizer');

    expect(result?.result).toBe('Rapat rilis');
    expect(aiCalls()).toHaveLength(1);
    expect(consentText()).toBeNull();
  });

  it('declining keeps the content on the device and records no consent', async () => {
    const pending = invokeAIContent<string>(NOTE_TEXT, 'title');

    const cancel = await screen.findByRole('button', { name: /batal/i });
    await act(async () => {
      fireEvent.click(cancel);
    });

    const result = await pending;
    expect(result?.error?.error).toBeTruthy();
    expect(result?.result).toBeUndefined();
    expect(aiCalls()).toHaveLength(0);
    expect(localStorage.getItem(CONSENT_KEY)).toBeNull();
  });
});

describe('photo consent, separate from note consent', () => {
  const codec: ImageCodec = {
    decode: async () => ({ width: 10, height: 10, source: {} as CanvasImageSource }),
    encodeJpeg: async () => 'SlBFRw==',
  };
  const photo = () => new File(['x'], 'foto.png', { type: 'image/png' });
  const ocrCalls = () => calls.filter((c) => c.url === OCR_URL);
  const photoConsentText = () => screen.queryByText(securityClaims.limits.aiPhoto);

  it('asks the photo consent even when note consent exists, and sends nothing on Batal', async () => {
    localStorage.setItem(CONSENT_KEY, '2026-11-09T00:00:00.000Z');
    // Settle the promise into a value now, so its rejection is handled before Batal is clicked.
    const outcome = extractTextFromImage(photo(), codec).then(
      () => 'sent',
      (error: Error) => error.message,
    );

    expect(await screen.findByText(securityClaims.limits.aiPhoto)).not.toBeNull();
    const cancel = await screen.findByRole('button', { name: /batal/i });
    await act(async () => {
      fireEvent.click(cancel);
    });

    expect(await outcome).toContain('Foto tidak dikirim ke penyedia AI');
    expect(ocrCalls()).toHaveLength(0);
    expect(localStorage.getItem(PHOTO_CONSENT_KEY)).toBeNull();
  });

  it('sends the photo after consent and does not ask again on this device', async () => {
    const first = extractTextFromImage(photo(), codec);
    const agree = await screen.findByRole('button', { name: /setuju/i });
    expect(ocrCalls()).toHaveLength(0);
    await act(async () => {
      fireEvent.click(agree);
    });

    expect(await first).toBe('Teks dari foto');
    expect(localStorage.getItem(PHOTO_CONSENT_KEY)).not.toBeNull();
    expect(localStorage.getItem(CONSENT_KEY)).toBeNull();
    await waitFor(() => expect(photoConsentText()).toBeNull());

    expect(await extractTextFromImage(photo(), codec)).toBe('Teks dari foto');
    expect(ocrCalls()).toHaveLength(2);
    expect(photoConsentText()).toBeNull();
  });
});
