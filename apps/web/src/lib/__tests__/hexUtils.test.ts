import { describe, it, expect } from 'vitest';
import { bytesToHex, hexToBytes } from '../encryption';

describe('hex conversion utilities', () => {
  it('should roundtrip bytes to hex and back', () => {
    const original = new Uint8Array([0, 1, 127, 128, 255]);
    const hex = bytesToHex(original);
    expect(hex).toBe('00017f80ff');
    const result = hexToBytes(hex);
    expect(result).toEqual(original);
  });

  it('should handle empty array', () => {
    const empty = new Uint8Array([]);
    expect(bytesToHex(empty)).toBe('');
  });
});
