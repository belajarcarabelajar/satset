import { describe, it, expect } from 'vitest';
import { FAQ_CATEGORIES } from '../PricingData';

describe('pricing FAQ on data security', () => {
  it('says photo to text sends the chosen photo to the AI provider after its own consent, and Satset does not store it', () => {
    const answer = FAQ_CATEGORIES.flatMap((category) => category.items)
      .find((item) => item.q === 'Is my data secure?')?.a ?? '';

    expect(answer).toMatch(/photo to text sends the photo you choose to the AI provider after a separate consent on each device, and Satset does not store it/);
  });
});
