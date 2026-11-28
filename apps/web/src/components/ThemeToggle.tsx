/**
 * @file ThemeToggle.tsx
 * @description Three-way theme toggle (Light / Dark / System) that persists the
 * selected mode via `ThemeContext`.  Renders as an ARIA `radiogroup` with one
 * button per theme option.
 *
 * Key exports:
 * - `ThemeToggle` — inline toggle widget used in Profile Settings
 *
 * Related modules:
 * - `@/contexts/ThemeContext` — global theme state and `setMode` setter
 */

import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';

/** Supported theme modes. */
type ThemeMode = 'light' | 'dark' | 'system';

/** Configuration for a single theme toggle button. */
interface ThemeButton {
  value: ThemeMode;
  icon: typeof Sun;
  /** Accessible label for the button. */
  label: string;
  /** Tailwind classes applied when this button is the active mode. */
  activeClasses: string;
}

/**
 * Inline three-way theme selector rendered as an ARIA `radiogroup`.
 *
 * Reads and writes theme mode via `useTheme()` from `ThemeContext`.
 * Label text is hidden on narrow screens (`sm:inline`) to save space.
 */
export function ThemeToggle() {
  const { mode, setMode } = useTheme();

  const buttons: ThemeButton[] = [
    {
      value: 'light',
      icon: Sun,
      label: 'Light',
      activeClasses: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    },
    {
      value: 'dark',
      icon: Moon,
      label: 'Dark',
      activeClasses: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
    },
    {
      value: 'system',
      icon: Monitor,
      label: 'System',
      activeClasses: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
    },
  ];

  const inactiveClasses = 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800';

  return (
    <div
      role="radiogroup"
      aria-label="Pilih tema tampilan"
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
    >
      {buttons.map(({ value, icon: Icon, label, activeClasses }) => {
        const isActive = mode === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setMode(value)}
            className={`
              flex items-center gap-2 px-3 py-2 rounded-md font-medium text-sm
              transition-all duration-200
              ${isActive ? activeClasses : inactiveClasses}
            `}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
