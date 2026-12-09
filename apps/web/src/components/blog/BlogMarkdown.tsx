/**
 * @file BlogMarkdown.tsx
 * @description Blog content renderer: Markdown (GFM) is converted to HTML with
 * `marked`, then sanitised with `sanitizeHtml`. Raw HTML inside the content goes
 * through the same sanitiser.
 *
 * Key exports:
 * - `BlogMarkdown`: article renderer with `prose` typography styles
 * - `renderContent`: converts Markdown to unsanitised HTML
 *
 * Related modules:
 * - `@/lib/sanitize`: `sanitizeHtml` DOMPurify wrapper (allows YouTube `<iframe>`)
 */

/* eslint-disable react-refresh/only-export-components */
import { marked } from 'marked';
import { sanitizeHtml } from '@/lib/sanitize';

/** Props for {@link BlogMarkdown}. */
interface BlogMarkdownProps {
  /** Raw blog post content in Markdown (GFM); embedded HTML is allowed. */
  content: string;
}

/** Converts Markdown (GFM) to HTML. The result is NOT sanitised. */
export function renderContent(content: string): string {
  return marked.parse(content, { async: false, gfm: true });
}

const EXTERNAL_HREF = /^https?:\/\//i;

/**
 * Adds `target` and `rel` to http(s) links. This runs after sanitising because
 * the shared sanitiser allow-list drops both attributes, and widening it would
 * change every other caller.
 */
function openExternalLinksInNewTab(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const link of template.content.querySelectorAll('a[href]')) {
    if (EXTERNAL_HREF.test(link.getAttribute('href') ?? '')) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    }
  }
  return template.innerHTML;
}

/**
 * Renders blog post content as a styled `<article>` with Tailwind Typography
 * (`prose`) classes.
 *
 * @param props - See {@link BlogMarkdownProps}.
 */
export function BlogMarkdown({ content }: BlogMarkdownProps) {
  const sanitizedHTML = openExternalLinksInNewTab(
    sanitizeHtml(renderContent(content), { allowIframe: true }),
  );

  return (
    <article
      className="prose prose-neutral dark:prose-invert max-w-none"
      dangerouslySetInnerHTML={{ __html: sanitizedHTML }}
    />
  );
}
