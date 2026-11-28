import { describe, it, expect } from 'vitest';
import { FEATURE_SECTIONS, PRICING_TIERS } from '../PricingData';

// The server meters image OCR per month: Free 10, Pro 100, Team 1,000 (ai_ocr quota).
describe('pricing for image OCR', () => {
  it('shows the monthly OCR quota of every plan in the comparison matrix', () => {
    const row = FEATURE_SECTIONS.flatMap((section) => section.features)
      .find((feature) => feature.feature === 'Image OCR (Text from Image)');

    expect(row).toEqual({ feature: 'Image OCR (Text from Image)', free: '10/mo', pro: '100/mo', team: '1,000/mo' });
  });

  it('lists image OCR among the Free plan features', () => {
    const free = PRICING_TIERS.find((tier) => tier.name === 'Free');

    expect(free?.features).toContain('Image OCR (10/mo)');
  });
});
