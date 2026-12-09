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
