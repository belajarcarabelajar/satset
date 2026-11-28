/**
 * ThemeContext — global light/dark/system theme management.
 *
 * Supports three modes:
 *  - 'light' / 'dark': explicit user preference
 *  - 'system': follows the OS prefers-color-scheme media query
 *
 * Persisted in localStorage under `satset-theme`. On first load, migrates
 * from the legacy 'darkMode' boolean key if present.
 *
 * The resolved theme (always 'light' or 'dark') is applied by toggling
 * the 'dark' class on <html>, which Tailwind's dark: variant uses.
 */
/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';

type ThemeMode = 'light' | 'dark' | 'system';
type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'satset-theme';

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  isSystem: boolean;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark' || stored === 'system') {
    return stored;
  }
  
  // Migration: check legacy 'darkMode' key from old toolbar toggle system
  const legacyDarkMode = localStorage.getItem('darkMode');
  if (legacyDarkMode !== null) {
    const migratedMode: ThemeMode = legacyDarkMode === 'true' ? 'dark' : 'light';
    localStorage.setItem(STORAGE_KEY, migratedMode);
    localStorage.removeItem('darkMode');
    return migratedMode;
  }
  
  return 'system';
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === 'system') {
    return getSystemTheme();
  }
  return mode;
}

export function ThemeProvider({ children }: { children: ReactNode }): JSX.Element {
  const [mode, setModeState] = useState<ThemeMode>(getInitialTheme);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveTheme(getInitialTheme())
  );

  useEffect(() => {
    const newResolvedTheme = resolveTheme(mode);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing derived state with DOM side effects
    setResolvedTheme(newResolvedTheme);

    if (newResolvedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    localStorage.setItem(STORAGE_KEY, mode);

    // Clean up legacy key if it still exists
    if (localStorage.getItem('darkMode') !== null) {
      localStorage.removeItem('darkMode');
    }
  }, [mode]);

  // When in 'system' mode, listen for OS theme changes (e.g., user
  // switches macOS to dark mode) and update the resolved theme live.
  useEffect(() => {
    if (mode !== 'system') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      const newResolvedTheme = getSystemTheme();
      setResolvedTheme(newResolvedTheme);

      if (newResolvedTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [mode]);

  const setMode = (newMode: ThemeMode) => {
    setModeState(newMode);
  };

  const toggleTheme = () => {
    setModeState((current) => {
      if (current === 'light') return 'dark';
      if (current === 'dark') return 'system';
      return 'light';
    });
  };

  const value: ThemeContextValue = {
    mode,
    resolvedTheme,
    setMode,
    toggleTheme,
    isSystem: mode === 'system',
  };

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
