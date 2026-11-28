/**
 * @file SidebarFilters.tsx
 * @description Active filter display and sort controls strip for the sidebar.
 * Renders a label-filter badge with a clear button when a label is active,
 * and conditionally renders {@link SidebarSortControls} when the filter panel
 * is expanded. Hidden entirely when the sidebar is collapsed.
 *
 * @module components/sidebar
 */

import { memo } from 'react';
import { X } from 'lucide-react';
import SidebarSortControls from './SidebarSortControls';
import { getSidebarStyles } from './sidebarStyles';

/** Props for the {@link SidebarFilters} component. */
interface SidebarFiltersProps {
  /** When true the sidebar is collapsed and this component renders nothing. */
  isCollapsed: boolean;
  /** The currently active label filter, or null when no filter is applied. */
  selectedLabel: string | null;
  /** Callback to clear the active label filter. */
  clearLabelFilter: () => void;
  /** Whether the sort/filter panel is currently expanded. */
  showFilters: boolean;
  /** Current sort order applied to the note list. */
  sortOrder: 'newest' | 'oldest' | 'alphabetical' | 'reverseAlphabetical';
  /** Callback to change the sort order. */
  setSortOrder: (order: 'newest' | 'oldest' | 'alphabetical' | 'reverseAlphabetical') => void;
  /** Whether dark mode is active; drives theming via {@link getSidebarStyles}. */
  isDarkMode: boolean;
}

/**
 * SidebarFilters renders the active-label badge and sort controls beneath the
 * {@link SidebarHeader}. It is memoized to avoid re-rendering on unrelated
 * parent state changes.
 */
const SidebarFilters = memo(({
  isCollapsed,
  selectedLabel,
  clearLabelFilter,
  showFilters,
  sortOrder,
  setSortOrder,
  isDarkMode
}: SidebarFiltersProps) => {
  if (isCollapsed) return null;

  const styles = getSidebarStyles(isDarkMode);

  return (
    <>
      {selectedLabel && (
        <div className={`p-2 border-b ${isDarkMode
          ? 'border-sidebar-border bg-sidebar-accent'
          : 'border-gray-200 bg-gray-50'
          }`}>
          <div className="flex items-center gap-2 text-sm">
            <span className={styles.text}>
              Filtered by:
            </span>
            <span className={`px-2 py-1 rounded-full text-xs font-semibold ${isDarkMode
              ? 'bg-sidebar-primary text-sidebar-primary-foreground'
              : 'bg-blue-500 text-white'
              }`}>
              {selectedLabel}
            </span>
            <button
              onClick={clearLabelFilter}
              className={`p-1 rounded ${styles.hoverBgSubtle}`}
              aria-label="Clear label filter"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {showFilters && (
        <div data-tour="sidebar-filters" className={`p-2 border-b ${styles.border}`}>
          <SidebarSortControls
            sortOrder={sortOrder}
            setSortOrder={setSortOrder}
            isDarkMode={isDarkMode}
          />
        </div>
      )}
    </>
  );
});

SidebarFilters.displayName = 'SidebarFilters';

export default SidebarFilters;
