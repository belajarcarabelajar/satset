import { describe, it, expect } from 'vitest';
import { escapeLikePattern, safeOrIlike } from '../queryUtils';

describe('escapeLikePattern', () => {
  it('should return plain text unchanged', () => {
    expect(escapeLikePattern('hello world')).toBe('hello world');
  });

  it('should escape percent wildcard', () => {
    expect(escapeLikePattern('100%')).toBe('100\\%');
  });

  it('should escape underscore wildcard', () => {
    expect(escapeLikePattern('user_name')).toBe('user\\_name');
  });

  it('should escape backslash', () => {
    expect(escapeLikePattern('path\\to')).toBe('path\\\\to');
  });

  it('should escape all special characters together', () => {
    expect(escapeLikePattern('%_\\')).toBe('\\%\\_\\\\');
  });

  it('should handle empty string', () => {
    expect(escapeLikePattern('')).toBe('');
  });

  it('should handle string with only wildcards', () => {
    expect(escapeLikePattern('%%%')).toBe('\\%\\%\\%');
  });

  it('should not alter SQL injection payloads (they are just strings)', () => {
    const payload = "' OR '1'='1";
    expect(escapeLikePattern(payload)).toBe("' OR '1'='1");
  });
});

describe('safeOrIlike', () => {
  it('should produce a valid PostgREST filter for plain text', () => {
    expect(safeOrIlike('title', 'hello')).toBe('title.ilike."%hello%"');
  });

  it('should escape LIKE wildcards inside the filter value', () => {
    const result = safeOrIlike('title', '100%');
    // LIKE escape: 100\%  →  PostgREST escape: 100\\%
    expect(result).toBe('title.ilike."%100\\\\%%"');
  });

  it('should escape double quotes inside the filter value', () => {
    const result = safeOrIlike('content', 'say "hi"');
    expect(result).toBe('content.ilike."%say \\"hi\\"%"');
  });

  it('should neutralise commas that could inject additional filter conditions', () => {
    // A comma in unquoted PostgREST filter values separates conditions.
    // Inside double quotes it is treated as a literal character.
    const malicious = 'test,id.eq.1';
    const result = safeOrIlike('title', malicious);
    expect(result).toContain('"');
    // The comma must be inside the quoted value, not as a separator
    expect(result).toBe('title.ilike."%test,id.eq.1%"');
  });

  it('should neutralise parentheses that could nest filter groups', () => {
    const malicious = 'test(id.eq.1)';
    const result = safeOrIlike('title', malicious);
    expect(result).toBe('title.ilike."%test(id.eq.1)%"');
  });

  it('should handle empty search string', () => {
    expect(safeOrIlike('title', '')).toBe('title.ilike."%%"');
  });

  it('should handle backslashes correctly through both escaping layers', () => {
    // Input: path\to
    // LIKE escape: path\\to
    // PostgREST escape of \\: \\\\
    const result = safeOrIlike('title', 'path\\to');
    expect(result).toBe('title.ilike."%path\\\\\\\\to%"');
  });

  it('should handle combined SQL injection payload', () => {
    const payload = "' OR '1'='1' --";
    const result = safeOrIlike('title', payload);
    // The payload is just a literal string inside the quoted ILIKE value
    expect(result).toContain('.ilike."');
    expect(result).toContain(payload);
    expect(result.endsWith('%"')).toBe(true);
  });

  it('should handle underscore wildcard in search', () => {
    const result = safeOrIlike('title', 'user_name');
    // underscore should be LIKE-escaped (\_ → \\_ in PostgREST quotes)
    expect(result).toBe('title.ilike."%user\\\\_name%"');
  });
});
