import { describe, it, expect } from 'vitest';
import { faqs } from '../guideContent';

describe('guide FAQ on privacy', () => {
  it('names the photo-to-text limit next to the other limits', () => {
    const answer = faqs.find((item) => item.question === 'Apakah note saya aman dan private?')?.answer ?? '';

    expect(answer).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\./);
  });
});
