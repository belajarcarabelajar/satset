/**
 * @file sidebarStyles.ts
 * @description Centralised Tailwind CSS class maps for sidebar theming.
 * Provides helpers that accept an `isDarkMode` flag and return consistent
 * class strings, eliminating repetitive inline ternary expressions across all
 * sidebar components.
 *
 * @module components/sidebar
 */

/**
 * Shared sidebar theme styles for consistent dark/light mode handling
 * Eliminates repetitive ternary expressions across sidebar components
 */

/**
 * Returns a record of Tailwind class strings for all common sidebar UI
 * elements (borders, backgrounds, text variants, label badges, buttons,
 * and spinners) adapted to the current theme.
 *
 * @param isDarkMode - When `true` dark-mode CSS custom-property classes are
 *   used; otherwise standard gray Tailwind palette classes are returned.
 * @returns An object whose keys map to Tailwind class strings.
 */
export const getSidebarStyles = (isDarkMode: boolean) => ({
    // Border styles
    border: isDarkMode ? 'border-sidebar-border' : 'border-gray-200',

    // Background styles
    hoverBg: isDarkMode ? 'hover:bg-sidebar-accent' : 'hover:bg-gray-100',
    hoverBgSubtle: isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200',
    activeBg: isDarkMode ? 'bg-sidebar-accent' : 'bg-gray-100',
    activeHoverBg: isDarkMode ? 'bg-gray-700' : 'bg-gray-200',

    // Text styles
    text: isDarkMode ? 'text-sidebar-foreground' : 'text-black',
    textMuted: isDarkMode ? 'text-sidebar-foreground/70' : 'text-gray-600',
    textSubtle: isDarkMode ? 'text-sidebar-foreground/50' : 'text-gray-500',
    textLabel: isDarkMode ? 'text-gray-400' : 'text-gray-600',

    // Label badge styles
    labelBadge: isDarkMode ? 'bg-blue-400/20 text-blue-300' : 'bg-blue-100 text-blue-700',
    labelBadgeActive: 'bg-blue-500 text-white',

    // Button styles  
    buttonHover: isDarkMode ? 'hover:bg-sidebar-border text-sidebar-foreground' : 'hover:bg-gray-200 text-black',

    // Loader/spinner styles
    spinner: isDarkMode ? 'text-gray-400' : 'text-gray-500',
});

/**
 * Get sort button style based on active state and dark mode
 */
export const getSortButtonStyle = (isActive: boolean, isDarkMode: boolean): string => {
    if (isActive) {
        return isDarkMode ? 'bg-gray-700' : 'bg-gray-200';
    }
    return isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200';
};
