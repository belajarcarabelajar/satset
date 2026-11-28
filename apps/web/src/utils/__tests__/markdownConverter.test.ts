import { describe, it, expect, vi } from 'vitest';
import { markdownToHtml, htmlToMarkdown, sanitizeMarkdown, stripMarkdown } from '../markdownConverter';

describe('markdownToHtml', () => {
  it('returns empty string for empty input', () => {
    expect(markdownToHtml('')).toBe('');
  });

  it.each([
    ['# H1', '<h1>H1</h1>'],
    ['## H2', '<h2>H2</h2>'],
    ['### H3', '<h3>H3</h3>'],
    ['#### H4', '<h4>H4</h4>'],
  ])('converts header %s', (md, expected) => {
    expect(markdownToHtml(md)).toBe(expected);
  });

  it('converts bold text', () => {
    expect(markdownToHtml('**text**')).toBe('<b>text</b>');
  });

  it('converts italic text', () => {
    expect(markdownToHtml('*text*')).toBe('<i>text</i>');
  });

  it('converts bold italic text', () => {
    expect(markdownToHtml('***text***')).toBe('<b><i>text</i></b>');
  });

  it('converts links', () => {
    expect(markdownToHtml('[text](url)')).toBe(
      '<a href="url" target="_blank" rel="noopener noreferrer">text</a>'
    );
  });

  it('converts unordered lists', () => {
    expect(markdownToHtml('- item')).toBe('<ul><li>item</li></ul>');
  });

  it('converts ordered lists', () => {
    expect(markdownToHtml('1. item')).toBe('<ol><li>item</li></ol>');
  });

  it('auto-links bare URLs', () => {
    const result = markdownToHtml('https://example.com');
    expect(result).toContain('href="https://example.com"');
    expect(result).toContain('target="_blank"');
  });

  it('converts line breaks', () => {
    expect(markdownToHtml('a\nb')).toBe('a<br>b');
  });

  it('escapes HTML entities but protects allowed spans', () => {
    // Valid span
    const result1 = markdownToHtml('<span style="font-size: 16px">safe</span>');
    expect(result1).toContain('<span style="font-size: 16px">safe</span>');

    // Invalid span property (should be escaped)
    const result2 = markdownToHtml('<span style="color: red;">unsafe</span>');
    expect(result2).toContain('&lt;span style="color: red;"&gt;unsafe</span>');
  });

  it('escapes standard HTML entities', () => {
    const result = markdownToHtml('<script>');
    expect(result).toContain('&lt;script&gt;');
    expect(result).not.toContain('<script>');
  });
});

describe('htmlToMarkdown', () => {
  it('returns empty string for empty input', () => {
    expect(htmlToMarkdown('')).toBe('');
  });

  it.each([
    ['<h1>H1</h1>', '# H1'],
    ['<h2>H2</h2>', '## H2'],
    ['<h3>H3</h3>', '### H3'],
    ['<h4>H4</h4>', '#### H4'],
  ])('converts heading %s', (html, expected) => {
    expect(htmlToMarkdown(html)).toBe(expected);
  });

  it('downgrades h5 and h6 to h4', () => {
    expect(htmlToMarkdown('<h5>H5</h5>')).toBe('#### H5');
    expect(htmlToMarkdown('<h6>H6</h6>')).toBe('#### H6');
  });

  it('converts bold, italic, and underline', () => {
    expect(htmlToMarkdown('<b>bold</b>')).toBe('**bold**');
    expect(htmlToMarkdown('<strong>bold</strong>')).toBe('**bold**');
    expect(htmlToMarkdown('<i>italic</i>')).toBe('*italic*');
    expect(htmlToMarkdown('<em>italic</em>')).toBe('*italic*');
    expect(htmlToMarkdown('<u>underline</u>')).toBe('underline'); // u tag
  });

  it('converts links', () => {
    expect(htmlToMarkdown('<a href="url">text</a>')).toBe('[text](url)');
    expect(htmlToMarkdown('<a>text without href</a>')).toBe('text without href');
  });

  it('converts unordered lists', () => {
    const result = htmlToMarkdown('<ul><li>a</li><li>b</li></ul>');
    expect(result).toContain('- a');
    expect(result).toContain('- b');
  });

  it('converts ordered lists', () => {
    const result = htmlToMarkdown('<ol><li>a</li><li>b</li></ol>');
    expect(result).toContain('1. a');
    expect(result).toContain('2. b');
  });
  
  it('handles stray li without parent gracefully', () => {
    const result = htmlToMarkdown('<li>stray</li>');
    expect(result).toBe('- stray');
  });

  it('converts paragraphs and divs', () => {
    expect(htmlToMarkdown('<p>text</p>')).toBe('text');
    expect(htmlToMarkdown('<div>text</div>')).toBe('text');
    expect(htmlToMarkdown('<div></div>')).toBe('');
    expect(htmlToMarkdown('<div>\n</div>')).toBe('');
  });

  it('converts line breaks', () => {
    expect(htmlToMarkdown('a<br>b')).toContain('a\nb');
  });

  it('handles span tags correctly', () => {
    // Empty span
    expect(htmlToMarkdown('<span>   </span>')).toBe('');
    
    // Span without style
    expect(htmlToMarkdown('<span>text</span>')).toBe('text');
    
    // Span with invalid style
    expect(htmlToMarkdown('<span style="color: red;">text</span>')).toBe('text');

    // Span with valid style
    expect(htmlToMarkdown('<span style="font-size: 16px">text</span>')).toBe('<span style="font-size: 16px">text</span>');

    // Span deduplication (outer has same as inner)
    expect(htmlToMarkdown('<span style="font-size: 16px"><span style="font-size: 16px">text</span></span>'))
      .toBe('<span style="font-size: 16px">text</span>');

    expect(htmlToMarkdown('<span style="line-height: 1.5"><span style="line-height: 1.5">text</span></span>'))
      .toBe('<span style="line-height: 1.5">text</span>');
      
    // Nested different valid styles should be kept if possible
    expect(htmlToMarkdown('<span style="font-size: 16px"><span style="line-height: 1.5">text</span></span>'))
      .toBe('<span style="font-size: 16px"><span style="line-height: 1.5">text</span></span>');
  });
});

describe('sanitizeMarkdown', () => {
  it('returns empty string for empty input', () => {
    expect(sanitizeMarkdown('')).toBe('');
  });

  it('strips span style tags and preserves content', () => {
    expect(sanitizeMarkdown('<span style="font-size: 16px">hello</span>')).toBe('hello');
  });

  it('handles nested spans', () => {
    const input = '<span style="font-size: 16px"><span style="line-height: 1.5">text</span></span>';
    expect(sanitizeMarkdown(input)).toBe('text');
  });
});

describe('stripMarkdown', () => {
  it('returns empty string for empty input', () => {
    expect(stripMarkdown('')).toBe('');
  });

  it('strips markdown formatting to plain text', () => {
    expect(stripMarkdown('**bold** and *italic*')).toBe('bold and italic');
  });

  it('returns raw markdown if DOM parsing fails', () => {
    const originalCreateElement = document.createElement;
    // Simulate error by mocking createElement to throw
    document.createElement = vi.fn().mockImplementation(() => {
      throw new Error('DOM Error');
    });

    try {
      expect(stripMarkdown('**bold**')).toBe('**bold**');
    } finally {
      document.createElement = originalCreateElement;
    }
  });
});
