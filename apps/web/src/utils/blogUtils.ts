/**
 * Calculate estimated reading time for markdown content.
 * Based on an average reading speed of 200 words per minute.
 */
export function calculateReadingTime(markdownContent: string): number {
  if (!markdownContent || !markdownContent.trim()) {
    return 1;
  }
  const wordCount = markdownContent.trim().split(/\s+/).length;
  return Math.max(1, Math.ceil(wordCount / 200));
}

/**
 * Generate a URL-friendly slug from a title string.
 * Preserves Unicode letters while removing special characters.
 */
export function generateSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  // Fallback for empty slugs (e.g. full CJK / Arabic titles after stripping)
  return slug || `post-${Date.now()}`;
}

/**
 * Format a date string for blog display.
 */
export function formatBlogDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Truncate text to a maximum length, adding ellipsis if needed.
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).trimEnd() + '…';
}
