import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createHash } from 'crypto';

/**
 * CSP Integrity Tests
 *
 * Validates that the Content-Security-Policy script hash in public/_headers
 * matches the actual inline script content in index.html.
 *
 * If this test fails, it means either:
 * 1. The inline script in index.html was modified without updating the CSP hash
 * 2. The CSP hash in _headers was changed incorrectly
 *
 * To fix: run `node -e "..."` to compute the new hash (see error message).
 */

const ROOT = resolve(__dirname, '../../..');

function extractInlineScriptContent(html: string): string {
  // Match the first <script>...</script> that is NOT type="application/ld+json" or type="module"
  const scriptRegex = /<script(?:\s[^>]*)?>([^]*?)<\/script>/g;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    const fullTag = match[0];
    // Skip typed scripts (JSON-LD, modules)
    if (fullTag.includes('type="application/ld+json"') || fullTag.includes('type="module"')) {
      continue;
    }
    return match[1];
  }
  throw new Error('No inline script found in index.html');
}

function computeSha256Base64(content: string): string {
  const hash = createHash('sha256').update(content, 'utf8').digest('base64');
  return `sha256-${hash}`;
}

function extractCspScriptHashes(headers: string): string[] {
  // Find the CSP header line
  const cspMatch = headers.match(/Content-Security-Policy:\s*(.+)/);
  if (!cspMatch) throw new Error('No CSP header found in _headers file');

  const csp = cspMatch[1];

  // Extract script-src directive
  const scriptSrcMatch = csp.match(/script-src\s+([^;]+)/);
  if (!scriptSrcMatch) throw new Error('No script-src directive in CSP');

  // Extract all sha256-* hashes
  const hashes: string[] = [];
  const hashRegex = /'(sha256-[A-Za-z0-9+/=]+)'/g;
  let hashMatch: RegExpExecArray | null;

  while ((hashMatch = hashRegex.exec(scriptSrcMatch[1])) !== null) {
    hashes.push(hashMatch[1]);
  }

  return hashes;
}

describe('CSP Integrity', () => {
  const html = readFileSync(resolve(ROOT, 'index.html'), 'utf-8');
  const headers = readFileSync(resolve(ROOT, 'public/_headers'), 'utf-8');
  const hasCspHeader = headers.includes('Content-Security-Policy:');
  const assertCachingOnlyHeaders = (): void => {
    expect(headers).toContain('# Caching rules only.');
    expect(headers).toContain('/assets/*');
    expect(headers).toContain('Cache-Control: public, max-age=31536000, immutable');
  };

  it('should have a CSP script hash that matches the inline anti-flicker script', () => {
    if (!hasCspHeader) {
      assertCachingOnlyHeaders();
      return;
    }

    const scriptContent = extractInlineScriptContent(html);
    const actualHash = computeSha256Base64(scriptContent);
    const cspHashes = extractCspScriptHashes(headers);

    expect(cspHashes).toContain(actualHash);
  });

  it('should include required CSP directives', () => {
    if (!hasCspHeader) {
      assertCachingOnlyHeaders();
      return;
    }

    const cspMatch = headers.match(/Content-Security-Policy:\s*(.+)/);
    expect(cspMatch).not.toBeNull();

    const csp = cspMatch![1];

    // Essential directives for a secure SPA
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain('script-src');
    expect(csp).toContain('style-src');
    expect(csp).toContain('img-src');
    expect(csp).toContain('font-src');
    expect(csp).toContain('connect-src');
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('should allow Google Fonts in style-src and font-src', () => {
    if (!hasCspHeader) {
      assertCachingOnlyHeaders();
      return;
    }

    const cspMatch = headers.match(/Content-Security-Policy:\s*(.+)/);
    const csp = cspMatch![1];

    // style-src must allow Google Fonts CSS
    const styleSrc = csp.match(/style-src\s+([^;]+)/);
    expect(styleSrc).not.toBeNull();
    expect(styleSrc![1]).toContain('https://fonts.googleapis.com');

    // font-src must allow Google Fonts files
    const fontSrc = csp.match(/font-src\s+([^;]+)/);
    expect(fontSrc).not.toBeNull();
    expect(fontSrc![1]).toContain('https://fonts.gstatic.com');
  });

  it('should validate security headers when CSP exists, otherwise validate cache-only fallback rules', () => {
    if (!hasCspHeader) {
      assertCachingOnlyHeaders();
      return;
    }

    expect(headers).toContain('Strict-Transport-Security:');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('Referrer-Policy:');
    expect(headers).toContain('Permissions-Policy:');
  });
});
