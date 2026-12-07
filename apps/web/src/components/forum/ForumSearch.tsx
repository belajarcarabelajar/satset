/**
 * @file ForumSearch.tsx
 * @description Live-search input for the community forum.
 * Shows a dropdown with recent searches (persisted in `localStorage`) and
 * instant search results from the API. Debounced at 300 ms to reduce
 * database queries. On Enter or "View all results" press, navigates to
 * the full-text search results page.
 *
 * @module components/forum
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Search, X } from 'lucide-react';
import { api } from '@/api/client';
import { safeOrIlike } from '@/lib/queryUtils';
import ForumCategoryBadge from './ForumCategoryBadge';
import { cn } from '@/lib/utils';

/** Shape of a search result row returned by the API. */
interface SearchResult {
  id: string;
  title: string;
  content: string;
  forum_categories: {
    name: string;
    slug: string;
    color: string;
    icon: string;
  } | null;
}

/** Props for the {@link ForumSearch} component. */
interface ForumSearchProps {
  /** Pre-filled search query (e.g. from URL search params). */
  defaultValue?: string;
  /** Custom search handler; if omitted the component navigates to the search page. */
  onSearch?: (query: string) => void;
  /** Additional Tailwind classes applied to the root wrapper. */
  className?: string;
}

/** Maximum number of recent searches to persist in `localStorage`. */
const MAX_RECENT_SEARCHES = 5;
/** Debounce delay in milliseconds before firing the search query. */
const SEARCH_DEBOUNCE_MS = 300;
/** Minimum query length before live search is triggered. */
const MIN_SEARCH_LENGTH = 2;

/**
 * Search input with a live-dropdown for the community forum.
 *
 * - Recent searches are stored under the `forum_recent_searches` localStorage key.
 * - Live results query `forum_threads` with an `OR ilike` on `title` and `content`.
 * - The dropdown closes on click outside via a `mousedown` listener.
 *
 * @param props - {@link ForumSearchProps}
 */
const ForumSearch = ({ defaultValue = '', onSearch, className }: ForumSearchProps) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load recent searches from localStorage
  useEffect(() => {
    const loadRecentSearches = () => {
      try {
        const stored = localStorage.getItem('forum_recent_searches');
        if (stored) {
          const parsed = JSON.parse(stored);
          setRecentSearches(Array.isArray(parsed) ? parsed : []);
        }
      } catch (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", 'Error loading recent searches:', error);
        }
      }
    };
    loadRecentSearches();
  }, []);

  // Save recent searches to localStorage
  const saveRecentSearch = useCallback((searchQuery: string) => {
    if (!searchQuery.trim()) return;

    setRecentSearches((prev) => {
      // Remove duplicates and add to front
      const updated = [searchQuery, ...prev.filter(s => s !== searchQuery)];
      // Keep only max items
      const trimmed = updated.slice(0, MAX_RECENT_SEARCHES);

      try {
        localStorage.setItem('forum_recent_searches', JSON.stringify(trimmed));
      } catch (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", 'Error saving recent searches:', error);
        }
      }

      return trimmed;
    });
  }, []);

  // Clear all recent searches
  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('forum_recent_searches');
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error clearing recent searches:', error);
      }
    }
  }, []);

  // Remove single recent search
  const removeRecentSearch = useCallback((searchQuery: string) => {
    setRecentSearches((prev) => {
      const updated = prev.filter(s => s !== searchQuery);
      try {
        localStorage.setItem('forum_recent_searches', JSON.stringify(updated));
      } catch (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", 'Error removing recent search:', error);
        }
      }
      return updated;
    });
  }, []);

  // Search for threads
  const searchThreads = useCallback(async (searchQuery: string) => {
    if (searchQuery.length < MIN_SEARCH_LENGTH) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const { data, error } = await api
        .from('forum_threads')
        .select('id, title, content, forum_categories(name, slug, color, icon)')
        .or(`${safeOrIlike('title', searchQuery)},${safeOrIlike('content', searchQuery)}`)
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      setResults(data || []);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error searching threads:', error);
      }
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (query.length >= MIN_SEARCH_LENGTH) {
      debounceTimerRef.current = setTimeout(() => {
        searchThreads(query);
      }, SEARCH_DEBOUNCE_MS);
    } else {
      setResults([]);
    }

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, searchThreads]);

  // Click outside handler
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    setIsOpen(true);
  };

  // Handle input focus
  const handleInputFocus = () => {
    setIsOpen(true);
  };

  // Handle clear button
  const handleClear = () => {
    setQuery('');
    setResults([]);
    inputRef.current?.focus();
  };

  // Handle Enter key
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && query.trim()) {
      saveRecentSearch(query);
      setIsOpen(false);
      if (onSearch) {
        onSearch(query);
      } else {
        navigate(`/app/community/forum/search?q=${encodeURIComponent(query)}`);
      }
    }
  };

  // Handle result click
  const handleResultClick = (threadId: string) => {
    saveRecentSearch(query);
    setIsOpen(false);
    navigate(`/app/community/forum/t/${threadId}`);
  };

  // Handle recent search click
  const handleRecentClick = (searchQuery: string) => {
    setQuery(searchQuery);
    setIsOpen(false);
    if (onSearch) {
      onSearch(searchQuery);
    } else {
      navigate(`/app/community/forum/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  // Handle "View all results" click
  const handleViewAllResults = () => {
    if (query.trim()) {
      saveRecentSearch(query);
      setIsOpen(false);
      navigate(`/app/community/forum/search?q=${encodeURIComponent(query)}`);
    }
  };

  // Truncate content snippet
  const getSnippet = (content: string, maxLength = 60) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + '...';
  };

  const showDropdown = isOpen && (query.length >= MIN_SEARCH_LENGTH || recentSearches.length > 0);

  return (
    <div ref={searchRef} className={cn('relative w-full', className)}>
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={handleInputFocus}
          onKeyDown={handleKeyDown}
          placeholder="Cari thread..."
          className="w-full pl-10 pr-10 py-2 bg-background border border-border rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/50 transition-shadow"
        />
        {query && (
          <button
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {showDropdown && (
        <div className="absolute z-50 w-full bg-popover border border-border rounded-lg shadow-lg mt-1 max-h-[400px] overflow-y-auto">
          {/* Recent Searches Section */}
          {recentSearches.length > 0 && query.length < MIN_SEARCH_LENGTH && (
            <div className="p-2 border-b border-border">
              <div className="flex items-center justify-between mb-2 px-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Pencarian Terbaru
                </span>
                <button
                  onClick={clearRecentSearches}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Hapus Semua
                </button>
              </div>
              {recentSearches.map((search, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between px-2 py-1.5 hover:bg-accent rounded-md group cursor-pointer"
                >
                  <span
                    onClick={() => handleRecentClick(search)}
                    className="flex-1 text-sm text-foreground"
                  >
                    {search}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeRecentSearch(search);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
                    aria-label="Remove"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Search Results Section */}
          {query.length >= MIN_SEARCH_LENGTH && (
            <div className="p-2">
              {isSearching ? (
                <div className="px-2 py-3 text-sm text-center text-muted-foreground">
                  Mencari...
                </div>
              ) : results.length > 0 ? (
                <>
                  <div className="text-xs font-medium text-muted-foreground mb-2 px-2">
                    Hasil
                  </div>
                  {results.map((result) => (
                    <div
                      key={result.id}
                      onClick={() => handleResultClick(result.id)}
                      className="px-2 py-2 hover:bg-accent rounded-md cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="text-sm font-medium text-foreground line-clamp-1 flex-1">
                          {result.title}
                        </h4>
                        {result.forum_categories && (
                          <ForumCategoryBadge
                            name={result.forum_categories.name}
                            color={result.forum_categories.color}
                            size="sm"
                          />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {getSnippet(result.content)}
                      </p>
                    </div>
                  ))}
                  <div className="mt-2 pt-2 border-t border-border">
                    <button
                      onClick={handleViewAllResults}
                      className="w-full px-2 py-1.5 text-sm text-primary hover:bg-accent rounded-md transition-colors text-left"
                    >
                      Lihat semua hasil untuk "{query}"
                    </button>
                  </div>
                </>
              ) : (
                <div className="px-2 py-3 text-sm text-center text-muted-foreground">
                  Tidak ada hasil
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ForumSearch;
