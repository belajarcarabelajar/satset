import { describe, it, expect } from 'vitest';
import { isYoutubeUrl, sanitizeHtml } from '../sanitize';

// ---------------------------------------------------------------------------
// isYoutubeUrl
// ---------------------------------------------------------------------------
describe('isYoutubeUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=abc123'],
    ['http://www.youtube.com/watch?v=abc123'],
    ['https://youtube.com/watch?v=abc123'],
    ['http://youtube.com/watch?v=abc123'],
    ['https://www.youtube-nocookie.com/embed/abc123'],
    ['http://www.youtube-nocookie.com/embed/abc123'],
    ['https://youtube-nocookie.com/embed/abc123'],
    ['http://youtube-nocookie.com/embed/abc123'],
  ])('should return true for valid YouTube URL: %s', (url) => {
    expect(isYoutubeUrl(url)).toBe(true);
  });

  it.each([
    ['https://www.vimeo.com/12345'],
    ['https://evil.com/youtube.com'],
    ['https://notyoutube.com/watch?v=abc'],
    ['https://www.youtube.com.evil.com/watch'],
    ['https://example.com/?redirect=https://youtube.com'],
  ])('should return false for non-YouTube domain: %s', (url) => {
    expect(isYoutubeUrl(url)).toBe(false);
  });

  it.each([
    ['ftp://www.youtube.com/watch?v=abc123'],
    ['data:text/html,<h1>hello</h1>'],
    ['javascript:alert(1)'],
  ])('should return false for disallowed protocol: %s', (url) => {
    expect(isYoutubeUrl(url)).toBe(false);
  });

  it.each([
    [''],
    ['not a url'],
    ['://missing-scheme'],
  ])('should return false for invalid URL: %s', (url) => {
    expect(isYoutubeUrl(url)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// sanitizeHtml
// ---------------------------------------------------------------------------
describe('sanitizeHtml', () => {
  // --- Allowed tags preserved ---
  it.each([
    ['<h1>Title</h1>', 'h1'],
    ['<h2>Sub</h2>', 'h2'],
    ['<h3>Sub</h3>', 'h3'],
    ['<h4>Sub</h4>', 'h4'],
    ['<h5>Sub</h5>', 'h5'],
    ['<h6>Sub</h6>', 'h6'],
    ['<p>Paragraph</p>', 'p'],
    ['<a href="https://example.com">link</a>', 'a'],
    ['<img src="img.png" alt="photo">', 'img'],
    ['<ul><li>item</li></ul>', 'ul/li'],
    ['<ol><li>item</li></ol>', 'ol/li'],
    ['<code>code</code>', 'code'],
    ['<pre>preformatted</pre>', 'pre'],
    ['<blockquote>quote</blockquote>', 'blockquote'],
    ['<em>italic</em>', 'em'],
    ['<strong>bold</strong>', 'strong'],
    ['<u>underline</u>', 'u'],
    ['<s>strikethrough</s>', 's'],
    ['<br>', 'br'],
    ['<hr>', 'hr'],
    ['<div>block</div>', 'div'],
    ['<span>inline</span>', 'span'],
    ['<figure><figcaption>cap</figcaption></figure>', 'figure/figcaption'],
    ['<table><thead><tr><th>H</th></tr></thead><tbody><tr><td>D</td></tr></tbody></table>', 'table'],
  ])('should preserve allowed tag: %s (%s)', (html) => {
    const result = sanitizeHtml(html);
    expect(result).toBe(html);
  });

  // --- Disallowed tags stripped ---
  it.each([
    ['<script>alert(1)</script>', ''],
    ['<form><input type="text" /></form>', ''],
    ['<textarea>text</textarea>', 'text'],
  ])('should strip disallowed tag: %s', (html, expected) => {
    expect(sanitizeHtml(html)).toBe(expected);
  });

  // --- style attribute stripped (CSS injection prevention) ---
  it('should strip style attribute from allowed tags', () => {
    const result = sanitizeHtml('<p style="color:red">text</p>');
    expect(result).toBe('<p>text</p>');
  });

  // --- Allowed attributes preserved ---
  it('should preserve href attribute on anchor tags', () => {
    const html = '<a href="https://example.com">link</a>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  it('should preserve src and alt attributes on img tags', () => {
    const html = '<img src="photo.jpg" alt="A photo" />';
    expect(sanitizeHtml(html)).toContain('src="photo.jpg"');
    expect(sanitizeHtml(html)).toContain('alt="A photo"');
  });

  it('should preserve title attribute', () => {
    const html = '<a href="#" title="tooltip">link</a>';
    expect(sanitizeHtml(html)).toContain('title="tooltip"');
  });

  it('should preserve class attribute', () => {
    const html = '<div class="my-class">content</div>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  it('should preserve data-text-align attribute', () => {
    const html = '<p data-text-align="center">centered</p>';
    expect(sanitizeHtml(html)).toContain('data-text-align="center"');
  });

  it('should preserve table-specific attributes', () => {
    const html = '<table><tbody><tr><td colspan="2" rowspan="3">cell</td></tr></tbody></table>';
    const result = sanitizeHtml(html);
    expect(result).toContain('colspan="2"');
    expect(result).toContain('rowspan="3"');
  });

  // --- Generic data attributes stripped (ALLOW_DATA_ATTR: false) ---
  it('should strip generic data-* attributes', () => {
    const result = sanitizeHtml('<div data-custom="val">text</div>');
    expect(result).not.toContain('data-custom');
    expect(result).toContain('text');
  });

  // --- iframe handling ---
  describe('iframe handling', () => {
    it('should allow YouTube iframe by default', () => {
      const html = '<iframe src="https://www.youtube.com/embed/abc123"></iframe>';
      const result = sanitizeHtml(html);
      expect(result).toContain('<iframe');
      expect(result).toContain('youtube.com');
    });

    it('should strip non-YouTube iframe', () => {
      const html = '<iframe src="https://evil.com/page"></iframe>';
      const result = sanitizeHtml(html);
      expect(result).not.toContain('<iframe');
    });

    it('should strip iframe when allowIframe is false', () => {
      const html = '<iframe src="https://www.youtube.com/embed/abc123"></iframe>';
      const result = sanitizeHtml(html, { allowIframe: false });
      expect(result).not.toContain('<iframe');
    });

    it('should preserve iframe-specific attributes on YouTube embeds', () => {
      const html = '<iframe src="https://www.youtube.com/embed/abc" allowfullscreen frameborder="0" allow="autoplay"></iframe>';
      const result = sanitizeHtml(html);
      expect(result).toContain('allowfullscreen');
      expect(result).toContain('frameborder="0"');
      expect(result).toContain('allow="autoplay"');
    });
  });

  // --- Empty input ---
  it('should return empty string for empty input', () => {
    expect(sanitizeHtml('')).toBe('');
  });
});
