/**
 * @file SidebarHeader.tsx
 * @description Top-bar component for the sidebar, providing note search, filter
 * toggle, and a fullscreen or close control.
 *
 * On desktop it renders a search input (forwarded via ref for programmatic
 * focus with Ctrl+K), a filter-panel toggle button, and a fullscreen toggle.
 * On mobile it replaces the fullscreen button with a close-sidebar button.
 *
 * @module components/sidebar
 */

import { memo, forwardRef } from 'react';
import { Filter, Maximize, Minimize, X } from 'lucide-react';
import { getSidebarStyles } from './sidebarStyles';

/** Props for the {@link SidebarHeader} component. */
interface SidebarHeaderProps {
  /** When true the sidebar is collapsed and most header content is hidden. */
  isCollapsed: boolean;
  /** Current value of the search input. */
  searchQuery: string;
  /** Callback to update the search query. */
  setSearchQuery: (query: string) => void;
  /** Whether the sort/filter panel below is currently visible. */
  showFilters: boolean;
  /** Callback to show or hide the filter panel. */
  setShowFilters: (show: boolean) => void;
  /** Whether dark mode is active; drives theming via {@link getSidebarStyles}. */
  isDarkMode: boolean;
  /** Whether the sidebar is displayed in fullscreen mode. */
  isFullScreen: boolean;
  /** Callback to toggle fullscreen mode (keyboard shortcut: Alt+A). */
  setIsFullScreen: (value: boolean) => void;
  /** When true a close button is rendered instead of the fullscreen toggle. */
  isMobile?: boolean;
  /** Called when the mobile close button is clicked. */
  onCloseMobileSidebar?: () => void;
}

/**
 * SidebarHeader renders the search bar, filter toggle, and fullscreen/close
 * button at the top of the sidebar. The search input is exposed via a forwarded
 * ref so the parent can focus it programmatically (e.g. on Ctrl+K).
 *
 * Memoized with `forwardRef` to prevent unnecessary re-renders while still
 * allowing the parent to control focus on the search input.
 */
const SidebarHeader = memo(forwardRef<HTMLInputElement, SidebarHeaderProps>(({
  isCollapsed,
  searchQuery,
  setSearchQuery,
  showFilters,
  setShowFilters,
  isDarkMode,
  isFullScreen,
  setIsFullScreen,
  isMobile = false,
  onCloseMobileSidebar
}, ref) => {
  const styles = getSidebarStyles(isDarkMode);

  return (
    <div className={`flex items-center justify-between p-2 border-b ${styles.border}`}>
      {!isCollapsed && (
        <>
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1">
              <input
                ref={ref}
                data-tour="sidebar-search"
                type="text"
                role="searchbox"
                aria-label="Search notes"
                placeholder="Search notes... (Ctrl+K)"
                className={`w-full px-2 py-1 pr-7 text-sm rounded border focus:outline-hidden focus:ring-1 ${isDarkMode
                    ? 'border-sidebar-border bg-sidebar-accent text-sidebar-foreground focus:ring-sidebar-ring'
                    : 'border-gray-300 bg-gray-50 text-black focus:ring-blue-500'
                  }`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  className={`absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded ${isDarkMode
                      ? 'hover:bg-sidebar-accent-hover'
                      : 'hover:bg-gray-200'
                    }`}
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  type="button"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <button
              data-tour="sidebar-filter-toggle"
              className={`p-1 rounded ${styles.hoverBg}`}
              onClick={() => setShowFilters(!showFilters)}
              aria-label="Toggle filters"
              aria-pressed={showFilters}
            >
              <Filter className="h-4 w-4" />
            </button>
          </div>
        </>
      )}
      {isMobile ? (
        <button
          className={`p-1 rounded ${styles.hoverBg}`}
          onClick={onCloseMobileSidebar}
          aria-label="Close sidebar"
          title="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      ) : (
        <button
          className={`p-1 rounded ${styles.hoverBg}`}
          onClick={() => setIsFullScreen(!isFullScreen)}
          aria-label={isFullScreen ? "Exit fullscreen" : "Enter fullscreen"}
          title={isFullScreen ? "Exit fullscreen (Alt+A)" : "Enter fullscreen (Alt+A)"}
        >
          {isFullScreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
}));

SidebarHeader.displayName = 'SidebarHeader';

export default SidebarHeader;
