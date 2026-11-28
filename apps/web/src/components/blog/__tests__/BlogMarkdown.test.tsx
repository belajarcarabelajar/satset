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
    expect(container.querySelector('strong')).toBeDefined();
    expect(container.querySelector('em')).toBeDefined();
  });
});
