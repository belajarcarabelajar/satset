/**
 * @file BlogMarkdown.tsx
 * @description Blog content renderer that handles both WYSIWYG HTML output and
 * plain Markdown.  HTML content (from the admin editor) is passed through as-is
 * after sanitisation.  Markdown content is converted to HTML via a structured
 * multi-pass renderer before sanitisation.
 *
 * Key exports:
 * - `BlogMarkdown` — article renderer with `prose` typography styles
 * - `renderContent` — internal helper that converts Markdown to HTML
 *
 * Related modules:
 * - `@/lib/sanitize` — `sanitizeHtml` DOMPurify wrapper (allows `<iframe>`)
 * - `BlogWysiwygEditor` — produces the HTML content consumed by this component
 */

/* eslint-disable react-refresh/only-export-components */
import { sanitizeHtml } from '@/lib/sanitize';

/** Props for {@link BlogMarkdown}. */
interface BlogMarkdownProps {
  /** Raw blog post content — either WYSIWYG HTML or plain Markdown. */
  content: string;
}

/**
 * Converts inline Markdown syntax (bold, italic, code, links, images) within
 * a single line of text — does NOT process block-level elements.
 */
function renderInline(text: string): string {
  let out = text;
  // Bold + italic
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
  // Inline code
  out = out.replace(/`(.+?)`/g, '<code>$1</code>');
  // Images (must come before links)
  out = out.replace(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    '<img src="$2" alt="$1" loading="lazy" />',
  );
  // Links
  out = out.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  );
  return out;
}

/**
 * Structured Markdown-to-HTML renderer.
 *
 * Processes content line-by-line in a single pass so block-level elements
 * (headings, lists, blockquotes, code blocks, horizontal rules) are emitted
 * before the fallback paragraph wrapper runs — preventing the double-wrapping
 * bug where `<li>` content was also wrapped in `<p>` tags.
 *
 * If the content looks like HTML (from the WYSIWYG editor) it is returned
 * as-is so the existing editor output is unaffected.
 */
export function renderContent(content: string): string {
  const trimmed = content.trim();

  // Detect WYSIWYG HTML: starts with a tag, or first non-empty line is a tag.
  if (/^<[a-zA-Z]/.test(trimmed)) {
    return content;
  }

  const lines = content.split('\n');
  const output: string[] = [];

  let inCodeBlock = false;
  let inUnorderedList = false;
  let inOrderedList = false;
  let inBlockquote = false;
  let codeLines: string[] = [];

  const closeOpenBlocks = () => {
    if (inUnorderedList) {
      output.push('</ul>');
      inUnorderedList = false;
    }
    if (inOrderedList) {
      output.push('</ol>');
      inOrderedList = false;
    }
    if (inBlockquote) {
      output.push('</blockquote>');
      inBlockquote = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    // --- Fenced code block ---
    if (line.startsWith('```')) {
      if (inCodeBlock) {
        // Close code block
        output.push('<pre><code>' + codeLines.join('\n') + '</code></pre>');
        codeLines = [];
        inCodeBlock = false;
      } else {
        closeOpenBlocks();
        inCodeBlock = true;
      }
      continue;
    }
    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // --- Horizontal rule ---
    if (/^---+$/.test(line)) {
      closeOpenBlocks();
      output.push('<hr />');
      continue;
    }

    // --- Headings ---
    const h4 = line.match(/^#### (.+)$/);
    if (h4) { closeOpenBlocks(); output.push(`<h4>${renderInline(h4[1])}</h4>`); continue; }
    const h3 = line.match(/^### (.+)$/);
    if (h3) { closeOpenBlocks(); output.push(`<h3>${renderInline(h3[1])}</h3>`); continue; }
    const h2 = line.match(/^## (.+)$/);
    if (h2) { closeOpenBlocks(); output.push(`<h2>${renderInline(h2[1])}</h2>`); continue; }
    const h1 = line.match(/^# (.+)$/);
    if (h1) { closeOpenBlocks(); output.push(`<h1>${renderInline(h1[1])}</h1>`); continue; }

    // --- Blockquote ---
    const bq = line.match(/^> (.+)$/);
    if (bq) {
      if (inUnorderedList) { output.push('</ul>'); inUnorderedList = false; }
      if (inOrderedList) { output.push('</ol>'); inOrderedList = false; }
      if (!inBlockquote) {
        output.push('<blockquote>');
        inBlockquote = true;
      }
      output.push(`<p>${renderInline(bq[1])}</p>`);
      continue;
    }
    if (inBlockquote) { output.push('</blockquote>'); inBlockquote = false; }

    // --- Unordered list item ---
    const ul = line.match(/^[-*] (.+)$/);
    if (ul) {
      if (inOrderedList) { output.push('</ol>'); inOrderedList = false; }
      if (!inUnorderedList) {
        output.push('<ul>');
        inUnorderedList = true;
      }
      output.push(`<li>${renderInline(ul[1])}</li>`);
      continue;
    }

    // --- Ordered list item ---
    const ol = line.match(/^\d+\. (.+)$/);
    if (ol) {
      if (inUnorderedList) { output.push('</ul>'); inUnorderedList = false; }
      if (!inOrderedList) {
        output.push('<ol>');
        inOrderedList = true;
      }
      output.push(`<li>${renderInline(ol[1])}</li>`);
      continue;
    }

    // --- Empty line: close open blocks, emit a spacer ---
    if (line.trim() === '') {
      closeOpenBlocks();
      output.push('');
      continue;
    }

    // --- Paragraph fallback ---
    closeOpenBlocks();
    output.push(`<p>${renderInline(line)}</p>`);
  }

  // Close any remaining open blocks at end of content
  closeOpenBlocks();
  if (inCodeBlock && codeLines.length > 0) {
    output.push('<pre><code>' + codeLines.join('\n') + '</code></pre>');
  }

  return output.join('\n');
}

/**
 * Renders blog post content as a styled `<article>` with Tailwind Typography
 * (`prose`) classes.
 *
 * Content is sanitised via `sanitizeHtml` (DOMPurify) before being injected via
 * `dangerouslySetInnerHTML`.  Both HTML (from the WYSIWYG editor) and plain
 * Markdown (converted by `renderContent`) are supported.
 *
 * @param props - See {@link BlogMarkdownProps}.
 */
export function BlogMarkdown({ content }: BlogMarkdownProps) {
  const renderedHTML = renderContent(content);
  const sanitizedHTML = sanitizeHtml(renderedHTML, { allowIframe: true });

  return (
    <article
      className="prose prose-neutral dark:prose-invert max-w-none"
      dangerouslySetInnerHTML={{ __html: sanitizedHTML }}
    />
  );
}
