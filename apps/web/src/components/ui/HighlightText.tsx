import { memo } from 'react';

interface HighlightTextProps {
  text: string;
  query: string;
  highlightClassName?: string;
}

/**
 * Escapes special regex characters in a string to make it safe for use in RegExp
 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * HighlightText component highlights matching text based on a search query
 * 
 * @param text - The text to display and potentially highlight
 * @param query - The search query to highlight (case-insensitive)
 * @param highlightClassName - Optional custom className for highlighted text
 * 
 * @example
 * <HighlightText text="Hello World" query="world" />
 * // Renders: Hello <mark class="...">World</mark>
 */
export const HighlightText = memo(({ 
  text, 
  query, 
  highlightClassName = 'bg-yellow-200 dark:bg-yellow-700 rounded px-0.5' 
}: HighlightTextProps) => {
  // If no query, return the text as-is
  if (!query.trim()) {
    return <>{text}</>;
  }
  
  // Escape special regex characters and create case-insensitive regex
  const escapedQuery = escapeRegExp(query.trim());
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  
  // Split text by the query matches
  const parts = text.split(regex);
  
  return (
    <>
      {parts.map((part, index) => {
        // Check if this part matches the query (case-insensitive)
        if (part.toLowerCase() === query.trim().toLowerCase()) {
          return (
            <mark key={index} className={highlightClassName}>
              {part}
            </mark>
          );
        }
        return part;
      })}
    </>
  );
});

HighlightText.displayName = 'HighlightText';
