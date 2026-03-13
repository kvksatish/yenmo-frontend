import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  createElement,
  type ReactNode,
} from 'react';
import { themes } from '@/themes';
import type { Theme } from '@/themes/types';

interface ThemeContextValue {
  theme: Theme;
  themeName: string;
  setTheme: (name: string) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = 'yenmo-theme';

/**
 * Convert a camelCase string to kebab-case.
 * e.g. "cardForeground" -> "card-foreground"
 */
function camelToKebab(str: string): string {
  return str.replace(/([A-Z])/g, '-$1').toLowerCase();
}

/**
 * Apply all CSS custom properties from a Theme object onto the document root.
 */
function applyTheme(theme: Theme): void {
  const root = document.documentElement;

  // Colors
  for (const [key, value] of Object.entries(theme.colors)) {
    root.style.setProperty(`--${camelToKebab(key)}`, value);
  }

  // Fonts
  root.style.setProperty('--font-sans', theme.fonts.sans);
  root.style.setProperty('--font-serif', theme.fonts.serif);
  root.style.setProperty('--font-mono', theme.fonts.mono);

  // Radius
  root.style.setProperty('--radius', theme.radius);

  // Shadows
  for (const [key, value] of Object.entries(theme.shadows)) {
    root.style.setProperty(`--shadow-${key}`, value);
  }

  // Toggle dark class for Tailwind
  if (theme.name === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

/**
 * Detect the user's system color-scheme preference.
 */
function getSystemTheme(): string {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

/**
 * Read stored theme name from localStorage, falling back to system preference.
 */
function getInitialThemeName(): string {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && themes[stored]) return stored;
  return getSystemTheme();
}

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [themeName, setThemeName] = useState<string>(getInitialThemeName);

  const theme = themes[themeName] ?? themes.light;

  // Apply theme to DOM whenever it changes
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Persist choice to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, themeName);
  }, [themeName]);

  // Listen for system preference changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      const stored = localStorage.getItem(STORAGE_KEY);
      // Only follow system if user hasn't explicitly chosen
      if (!stored) {
        setThemeName(e.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const setTheme = useCallback((name: string) => {
    if (themes[name]) {
      setThemeName(name);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeName((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return createElement(
    ThemeContext.Provider,
    { value: { theme, themeName, setTheme, toggleTheme } },
    children,
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
