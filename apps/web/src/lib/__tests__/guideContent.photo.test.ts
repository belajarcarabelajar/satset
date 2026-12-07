import { describe, it, expect } from 'vitest';
import { faqs, guideSections, quickStartSteps, tips } from '../guideContent';

describe('guide FAQ on privacy', () => {
  it('names the photo-to-text limit next to the other limits', () => {
    const answer = faqs.find((item) => item.question === 'Apakah note saya aman dan private?')?.answer ?? '';

    expect(answer).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\./);
  });
});

const collectText = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectText);
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectText);
  return [];
};

describe('guide without the archived Obsidian plugin', () => {
  it('has no Obsidian step, section, tip or FAQ', () => {
    const text = collectText([quickStartSteps, guideSections, tips, faqs]);

    // Positive control: the collector reaches the FAQ answers.
    expect(text.some((line) => line.includes('Satset Principles'))).toBe(true);
    expect(text.filter((line) => /obsidian|plugin/i.test(line))).toEqual([]);
  });
});
