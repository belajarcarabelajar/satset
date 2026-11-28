import { useEffect, RefObject } from 'react';

interface UseSearchShortcutOptions {
  searchInputRef: RefObject<HTMLInputElement>;
  onExpand?: () => void;
}

/**
 * Global keyboard shortcut hook for search functionality
 * - Ctrl+K (Windows/Linux) or Cmd+K (macOS): Focus and select search input
 * - Escape: Blur search input
 */
export function useSearchShortcut({
  searchInputRef,
  onExpand
}: UseSearchShortcutOptions) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K or Cmd+K to focus search
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        
        // If sidebar is collapsed, expand it first
        if (onExpand) {
          onExpand();
        }
        
        // Focus and select text in search input
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      }
      
      // Escape to blur search input
      if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        searchInputRef.current?.blur();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [searchInputRef, onExpand]);
}
