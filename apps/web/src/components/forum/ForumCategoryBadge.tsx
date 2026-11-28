/**
 * @file ForumCategoryBadge.tsx
 * @description Pill-shaped badge that represents a forum category with a
 * colour-coded background. Used in thread cards, breadcrumbs, and search
 * result items throughout the community forum.
 *
 * @module components/forum
 */

import { cn } from '@/lib/utils';

/** Props for the {@link ForumCategoryBadge} component. */
interface ForumCategoryBadgeProps {
  /** Category name displayed inside the badge. */
  name: string;
  /** Semantic colour key mapped to Tailwind colour classes. Supported values:
   *  `'orange'` | `'blue'` | `'red'` | `'purple'` | `'green'` | `'yellow'` */
  color: string;
  /** Controls padding and font size. Defaults to `'sm'`. */
  size?: 'sm' | 'md';
}

/** Tailwind classes keyed by colour name for badge background and text. */
const COLOR_STYLES: Record<string, string> = {
  orange: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
  green: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  yellow: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300',
};

/** Tailwind classes keyed by size variant for padding and font size. */
const SIZE_STYLES: Record<string, string> = {
  sm: 'text-xs px-2 py-0.5',
  md: 'text-sm px-2.5 py-1',
};

/**
 * Renders a coloured pill badge for a forum category.
 *
 * Falls back to the `'orange'` colour style when an unknown `color` is supplied.
 *
 * @param props - {@link ForumCategoryBadgeProps}
 */
const ForumCategoryBadge = ({ name, color, size = 'sm' }: ForumCategoryBadgeProps) => {
  const colorClass = COLOR_STYLES[color] || COLOR_STYLES.orange;
  const sizeClass = SIZE_STYLES[size];

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-medium',
        colorClass,
        sizeClass
      )}
    >
      {name}
    </span>
  );
};

export default ForumCategoryBadge;
