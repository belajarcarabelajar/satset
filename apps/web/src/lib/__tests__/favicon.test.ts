import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

/**
 * Favicon and logo tests (Google Search eligibility).
 *
 * Google only shows a favicon in search results when the home page links one
 * in BMP, GIF, ICO, PNG, or JPEG (WebP is not eligible), square, ideally
 * larger than 48x48. The logo in JSON-LD must be a crawlable image of at
 * least 112x112. These tests check index.html, manifest.json, and the files
 * in public/ so a WebP-only favicon cannot come back unnoticed.
 */

const ROOT = resolve(__dirname, '../../..');
const PUBLIC = resolve(ROOT, 'public');
const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');

function linkTags(): string[] {
  return html.match(/<link\b[^>]*>/g) ?? [];
}

function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

function pngSize(file: string): { width: number; height: number } {
  const buf = readFileSync(resolve(PUBLIC, file));
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe('favicon links in index.html', () => {
  it('links /favicon.ico as a 48x48 ICO before any WebP icon', () => {
    const icons = linkTags().filter((t) => attr(t, 'rel') === 'icon');
    const ico = icons.findIndex((t) => attr(t, 'href') === '/favicon.ico');
    expect(ico).toBeGreaterThanOrEqual(0);
    expect(attr(icons[ico], 'sizes')).toBe('48x48');
    const webp = icons.findIndex((t) => attr(t, 'type') === 'image/webp');
    if (webp >= 0) expect(webp).toBeGreaterThan(ico);
  });

  it('links a 192x192 PNG icon', () => {
    const tag = linkTags().find(
      (t) => attr(t, 'rel') === 'icon' && attr(t, 'href') === '/icon-192.png',
    );
    expect(tag).toBeDefined();
    expect(attr(tag!, 'type')).toBe('image/png');
    expect(attr(tag!, 'sizes')).toBe('192x192');
  });

  it('links a PNG apple-touch-icon', () => {
    const tags = linkTags().filter((t) => attr(t, 'rel') === 'apple-touch-icon');
    expect(tags.map((t) => attr(t, 'href'))).toEqual(['/apple-touch-icon.png']);
  });
});

describe('icon files in public/', () => {
  it('favicon.ico holds 16, 32 and 48 px images', () => {
    const buf = readFileSync(resolve(PUBLIC, 'favicon.ico'));
    expect(buf.readUInt16LE(0)).toBe(0);
    expect(buf.readUInt16LE(2)).toBe(1);
    const count = buf.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => buf[6 + i * 16]).sort((a, b) => a - b);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it.each([
    ['icon-192.png', 192],
    ['apple-touch-icon.png', 180],
    ['logo-512.png', 512],
  ])('%s is a square %d px PNG', (file, px) => {
    expect(pngSize(file)).toEqual({ width: px, height: px });
  });
});

describe('JSON-LD logo', () => {
  it('publisher has a PNG logo of at least 112 px that exists in public/', () => {
    const block = html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/);
    expect(block).not.toBeNull();
    const data = JSON.parse(block![1]);
    const logo = data.publisher?.logo;
    const url: string = typeof logo === 'string' ? logo : logo?.url;
    expect(url).toMatch(/^https:\/\/satset\.belajarcarabelajar\.com\/.+\.png$/);
    const file = new URL(url).pathname.slice(1);
    expect(existsSync(resolve(PUBLIC, file))).toBe(true);
    expect(pngSize(file).width).toBeGreaterThanOrEqual(112);
  });
});

describe('manifest.json icons', () => {
  it('uses PNG files that exist, no WebP', () => {
    const manifest = JSON.parse(readFileSync(resolve(PUBLIC, 'manifest.json'), 'utf8'));
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png');
      const { width } = pngSize(icon.src.slice(1));
      expect(icon.sizes).toBe(`${width}x${width}`);
    }
  });
});
