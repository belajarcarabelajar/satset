import { describe, it, expect } from 'vitest';
import { fitWithin, prepareImageForOcr, type ImageCodec, type DecodedImage } from '../imagePrep';

// Expected sizes are worked by hand from the plan's limit: long edge at most 2576 px,
// aspect ratio kept (Claude's high-resolution tier, vision doc 2026-11-10).
describe('fitWithin', () => {
  it.each([
    [4000, 3000, 2576, 1932],
    [3000, 6000, 1288, 2576],
    [1000, 800, 1000, 800],
    [2576, 100, 2576, 100],
  ])('fits %ix%i into %ix%i', (w, h, ew, eh) => {
    expect(fitWithin(w, h, 2576)).toEqual({ width: ew, height: eh });
  });
});

interface EncodeCall {
  width: number;
  height: number;
  quality: number;
}

const fakeCodec = (width: number, height: number, encoded: EncodeCall[]): ImageCodec => ({
  decode: async () => ({ width, height, source: {} as CanvasImageSource }) as DecodedImage,
  encodeJpeg: async (_image, w, h, quality) => {
    encoded.push({ width: w, height: h, quality });
    return 'SlBFRw==';
  },
});

describe('prepareImageForOcr', () => {
  it.each(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp'])(
    'sends %s as a JPEG no larger than 2576 px on the long edge',
    async (type) => {
      const encoded: EncodeCall[] = [];
      const file = new File(['x'], 'photo', { type });

      const result = await prepareImageForOcr(file, fakeCodec(4000, 3000, encoded));

      expect(result).toEqual({ base64: 'SlBFRw==', mimeType: 'image/jpeg' });
      expect(encoded).toEqual([{ width: 2576, height: 1932, quality: 0.9 }]);
    },
  );

  it('re-encodes a small image at its own size', async () => {
    const encoded: EncodeCall[] = [];

    await prepareImageForOcr(new File(['x'], 'p.png', { type: 'image/png' }), fakeCodec(640, 480, encoded));

    expect(encoded).toEqual([{ width: 640, height: 480, quality: 0.9 }]);
  });

  it('says the photo cannot be read when decoding fails', async () => {
    const codec: ImageCodec = {
      decode: async () => {
        throw new Error('decode failed');
      },
      encodeJpeg: async () => 'unused',
    };

    await expect(prepareImageForOcr(new File(['x'], 'p.png', { type: 'image/png' }), codec)).rejects.toThrow(
      'Gambar tidak bisa dibaca. Coba foto lain.',
    );
  });
});
