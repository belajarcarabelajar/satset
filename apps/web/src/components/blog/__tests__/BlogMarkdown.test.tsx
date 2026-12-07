import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BlogMarkdown } from '../BlogMarkdown';

describe('BlogMarkdown', () => {
  it('should render heading elements', () => {
    render(<BlogMarkdown content="# Hello World" />);
    expect(screen.getByText('Hello World')).toBeDefined();
  });

  it('should render paragraphs', () => {
    render(<BlogMarkdown content="This is a paragraph." />);
    expect(screen.getByText('This is a paragraph.')).toBeDefined();
  });

  it('should strip script tags (XSS prevention)', () => {
    const { container } = render(
      <BlogMarkdown content='<script>alert("xss")</script>Hello' />
    );
    expect(container.innerHTML).not.toContain('<script>');
    expect(container.innerHTML).not.toContain('alert');
  });

  it('should strip onclick attributes (XSS prevention)', () => {
    const { container } = render(
      <BlogMarkdown content='<a href="#" onclick="alert(1)">Click</a>' />
    );
    expect(container.innerHTML).not.toContain('onclick');
  });

  it('should strip onerror attributes on images (XSS prevention)', () => {
    const { container } = render(
      <BlogMarkdown content='<img src="x" onerror="alert(1)">' />
    );
    expect(container.innerHTML).not.toContain('onerror');
  });

  it('should allow safe HTML tags', () => {
    const { container } = render(
      <BlogMarkdown content="**bold** and *italic*" />
    );
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelector('em')?.textContent).toBe('italic');
  });

  it('keeps a YouTube embed', () => {
    const { container } = render(
      <BlogMarkdown content={'<iframe src="https://www.youtube.com/embed/abc123"></iframe>'} />
    );
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe('https://www.youtube.com/embed/abc123');
  });

  it('removes an iframe from any other host', () => {
    const { container } = render(
      <BlogMarkdown content={'<iframe src="https://evil.example/embed"></iframe>'} />
    );
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('drops a javascript: link target', () => {
    const { container } = render(<BlogMarkdown content="[klik](javascript:alert(1))" />);
    expect(container.innerHTML).not.toContain('javascript:');
  });

  it('renders a GFM table with header and data cells', () => {
    const content = ['| Fitur | Status |', '| --- | --- |', '| Sync | Ya |'].join('\n');
    const { container } = render(<BlogMarkdown content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(Array.from(table!.querySelectorAll('th')).map((th) => th.textContent)).toEqual(['Fitur', 'Status']);
    expect(Array.from(table!.querySelectorAll('td')).map((td) => td.textContent)).toEqual(['Sync', 'Ya']);
  });

  it('opens an external link in a new tab with noopener noreferrer', () => {
    const { container } = render(
      <BlogMarkdown content="Lihat [Obsidian](https://obsidian.md) dulu." />
    );
    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://obsidian.md');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('keeps an internal link in the same tab', () => {
    const { container } = render(<BlogMarkdown content="Baca [blog](/blog) kami." />);
    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/blog');
    expect(link?.hasAttribute('target')).toBe(false);
    expect(link?.hasAttribute('rel')).toBe(false);
  });

  it('strips a script block placed between Markdown paragraphs', () => {
    const content = 'Paragraf satu.\n\n<script>window.pwned = 1</script>\n\nParagraf dua.';
    const { container } = render(<BlogMarkdown content={content} />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('pwned');
    expect(container.querySelectorAll('p')).toHaveLength(2);
  });

  it('renders a loose list as one list with every item', () => {
    const content = '- Satu\n\n- Dua\n\n- Tiga';
    const { container } = render(<BlogMarkdown content={content} />);
    expect(container.querySelectorAll('ul')).toHaveLength(1);
    expect(Array.from(container.querySelectorAll('li')).map((li) => li.textContent?.trim())).toEqual(['Satu', 'Dua', 'Tiga']);
  });

  it('renders inline code inside a heading', () => {
    const { container } = render(<BlogMarkdown content="## Pakai `satset sync` sekarang" />);
    const heading = container.querySelector('h2');
    expect(heading?.querySelector('code')?.textContent).toBe('satset sync');
  });

  it('keeps the prose wrapper classes on the article', () => {
    const { container } = render(<BlogMarkdown content="Halo" />);
    expect(container.querySelector('article')?.className).toBe('prose prose-neutral dark:prose-invert max-w-none');
  });
});
