import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockInvoke, mockGetSupabaseFunctionError, mockPhotoConsent } = vi.hoisted(() => {
  return {
    mockInvoke: vi.fn(),
    mockGetSupabaseFunctionError: vi.fn(),
    mockPhotoConsent: vi.fn()
  };
});

vi.mock('@/integrations/supabase/client', () => ({ 
  supabase: {
    functions: {
      invoke: mockInvoke
    }
  } 
}));

vi.mock('@/utils/errorUtils', () => ({ 
  getSupabaseFunctionError: mockGetSupabaseFunctionError 
}));

vi.mock('@/utils/aiContentUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/aiContentUtils')>()),
  requestAiPhotoConsent: mockPhotoConsent
}));

import { isImageFile, validateImageFile, extractTextFromImage } from '../imageOCR';
import type { ImageCodec } from '../imagePrep';

// A codec that skips real pixels (jsdom has no canvas) and returns a fixed JPEG payload.
const fakeCodec: ImageCodec = {
  decode: async () => ({ width: 800, height: 600, source: {} as CanvasImageSource }),
  encodeJpeg: async () => 'SlBFRw=='
};

const apiError = (body: unknown) => ({ data: null, error: new Error(JSON.stringify(body)) });

const createMockFile = (type: string, content: string = 'test'): File => {
  const blob = new Blob([content], { type });
  return new File([blob], 'test.png', { type });
};

describe('isImageFile', () => {
  it.each([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/bmp',
  ])('returns true for supported type %s', (type) => {
    expect(isImageFile(createMockFile(type))).toBe(true);
  });

  it.each([
    'application/pdf',
    'text/plain',
    'image/svg+xml',
  ])('returns false for unsupported type %s', (type) => {
    expect(isImageFile(createMockFile(type))).toBe(false);
  });
});

describe('validateImageFile', () => {
  it('returns null for a valid image file', () => {
    expect(validateImageFile(createMockFile('image/png'))).toBeNull();
  });

  it('returns error string for unsupported type', () => {
    const result = validateImageFile(createMockFile('application/pdf'));
    expect(result).toBeTypeOf('string');
    expect(result).toContain('application/pdf');
  });

  it('returns error string for file exceeding 10MB', () => {
    const file = createMockFile('image/png');
    Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 + 1 });
    const result = validateImageFile(file);
    expect(result).toBeTypeOf('string');
    expect(result).toContain('10MB');
  });
});

describe('extractTextFromImage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPhotoConsent.mockResolvedValue(true);
    mockGetSupabaseFunctionError.mockImplementation(async (error: unknown, fallback: string) =>
      error instanceof Error && error.message ? error.message : fallback
    );
  });

  it('sends the photo as a shrunk JPEG and returns extractedText', async () => {
    mockInvoke.mockResolvedValueOnce({ data: { extractedText: 'Hello world' }, error: null });

    const result = await extractTextFromImage(createMockFile('image/png'), fakeCodec);

    expect(result).toBe('Hello world');
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledWith('process-image', {
      body: { imageBase64: 'SlBFRw==', mimeType: 'image/jpeg', photoConsent: 'v1' }
    });
  });

  it('sends nothing when the photo consent is refused', async () => {
    mockPhotoConsent.mockResolvedValueOnce(false);

    await expect(extractTextFromImage(createMockFile('image/png'), fakeCodec)).rejects.toThrow(
      'Foto tidak dikirim ke penyedia AI karena belum ada persetujuan di perangkat ini.'
    );
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('throws the no-text message when the photo has no text', async () => {
    mockInvoke.mockResolvedValueOnce({ data: { extractedText: '' }, error: null });

    await expect(extractTextFromImage(createMockFile('image/png'), fakeCodec)).rejects.toThrow(
      'Tidak ada teks yang terdeteksi dalam gambar.'
    );
  });

  it.each([
    ['ai_budget_exhausted', 'Kuota AI Satset bulan ini sudah habis. Fitur AI aktif lagi awal bulan depan.'],
    ['ai_unconfigured', 'Fitur AI sedang tidak aktif di server. Coba lagi nanti.'],
    ['ai_failed', 'Layanan AI gagal membaca foto ini. Coba lagi sebentar lagi.'],
    ['unsupported_image', 'Format gambar tidak didukung. Gunakan JPG, PNG, GIF, atau WebP.'],
    ['image_too_large', 'Gambar terlalu besar. Coba foto yang lebih kecil.'],
    ['consent_required', 'Versi aplikasi ini sudah lama. Muat ulang halaman, lalu coba lagi.']
  ])('shows the Indonesian message for %s', async (code, message) => {
    mockInvoke.mockResolvedValueOnce(apiError({ error: 'x', code }));

    await expect(extractTextFromImage(createMockFile('image/png'), fakeCodec)).rejects.toThrow(message);
  });

  it('says the monthly photo quota is used up on a 403 limit', async () => {
    mockInvoke.mockResolvedValueOnce(apiError({ error: 'Rate limit exceeded: ai_ocr has limit of 10' }));

    await expect(extractTextFromImage(createMockFile('image/png'), fakeCodec)).rejects.toThrow(
      'Kuota foto ke teks bulan ini sudah habis.'
    );
  });

  it('falls back to the generic error text for an unknown failure', async () => {
    const mockError = new Error('Function failed');
    mockInvoke.mockResolvedValueOnce({ data: null, error: mockError });
    mockGetSupabaseFunctionError.mockResolvedValueOnce('Translated error message');

    await expect(extractTextFromImage(createMockFile('image/png'), fakeCodec)).rejects.toThrow('Translated error message');
    expect(mockGetSupabaseFunctionError).toHaveBeenCalledWith(mockError, expect.any(String));
  });

  it('says the photo cannot be read when decoding fails', async () => {
    const broken: ImageCodec = {
      decode: async () => {
        throw new Error('decode failed');
      },
      encodeJpeg: async () => 'unused'
    };

    await expect(extractTextFromImage(createMockFile('image/png'), broken)).rejects.toThrow(
      'Gambar tidak bisa dibaca. Coba foto lain.'
    );
    expect(mockInvoke).not.toHaveBeenCalled();
  });
});
