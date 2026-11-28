/**
 * @file SidebarSortControls.tsx
 * @description Row of sort-order toggle buttons rendered inside the sidebar
 * filter panel. Supports Newest, Oldest, A-Z, and Z-A orderings.
 * Active button styling is provided by {@link getSortButtonStyle}.
 *
 * @module components/sidebar
 */

import { SortDesc, SortAsc } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getSortButtonStyle, getSidebarStyles } from './sidebarStyles';

/** Props for the {@link SidebarSortControls} component. */
interface SidebarSortControlsProps {
  /** The currently active sort order. */
  sortOrder: 'newest' | 'oldest' | 'alphabetical' | 'reverseAlphabetical';
  /** Callback to change the sort order. */
  setSortOrder: (order: 'newest' | 'oldest' | 'alphabetical' | 'reverseAlphabetical') => void;
  /** Whether dark mode is active; drives active/hover button styling. */
  isDarkMode: boolean;
}

/**
 * SidebarSortControls renders four sort-order buttons (Newest, Oldest, A-Z,
 * Z-A). The active button receives a highlighted style returned by
 * {@link getSortButtonStyle}.
 */
const SidebarSortControls = ({ sortOrder, setSortOrder, isDarkMode }: SidebarSortControlsProps) => {
  const styles = getSidebarStyles(isDarkMode);

  return (
    <div data-tour="sidebar-sort" className="flex flex-col gap-2">
      <div>
        <label className={`text-xs ${styles.textLabel}`}>Sort by</label>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSortOrder('newest')}
            className={cn(
              "text-xs flex items-center gap-1 p-1 rounded",
              getSortButtonStyle(sortOrder === 'newest', isDarkMode)
            )}
          >
            <SortDesc className="h-3.5 w-3.5" /> Newest
          </button>
          <button
            onClick={() => setSortOrder('oldest')}
            className={cn(
              "text-xs flex items-center gap-1 p-1 rounded",
              getSortButtonStyle(sortOrder === 'oldest', isDarkMode)
            )}
          >
            <SortAsc className="h-3.5 w-3.5" /> Oldest
          </button>
          <button
            onClick={() => setSortOrder('alphabetical')}
            className={cn(
              "text-xs flex items-center gap-1 p-1 rounded",
              getSortButtonStyle(sortOrder === 'alphabetical', isDarkMode)
            )}
          >
            A-Z
          </button>
          <button
            onClick={() => setSortOrder('reverseAlphabetical')}
            className={cn(
              "text-xs flex items-center gap-1 p-1 rounded",
              getSortButtonStyle(sortOrder === 'reverseAlphabetical', isDarkMode)
            )}
          >
            Z-A
          </button>
        </div>
      </div>
    </div>
  );
};

export default SidebarSortControls;
