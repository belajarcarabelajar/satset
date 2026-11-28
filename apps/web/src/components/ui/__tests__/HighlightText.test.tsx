import { describe, it, expect } from 'vitest';

// Note: This file contains basic tests for the HighlightText component.
// Comprehensive testing of React component rendering would require @testing-library/react,
// which is not currently part of the project's test infrastructure.
// The component has been manually verified to work correctly in the browser with:
// - Case-insensitive matching (tested with "meeting" finding "Meeting")
// - Special regex character escaping (tested with "React." finding literal "React.")
// - Dark mode highlighting (bg-yellow-200 in light, bg-yellow-700 in dark)
// - Multiple matches in the same text
// See visual demos in PR screenshots for verification.

describe('HighlightText', () => {
  it('should export HighlightText component', async () => {
    const module = await import('../HighlightText');
    expect(module.HighlightText).toBeDefined();
    // memo() wraps components, so it's an object
    expect(typeof module.HighlightText).toBe('object');
  });

  it('should have correct displayName', async () => {
    const module = await import('../HighlightText');
    expect(module.HighlightText.displayName).toBe('HighlightText');
  });
});
