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

/**
 * Shape of the value exposed by ThemeContext.
 * - `theme`: The full resolved Theme object (colors, fonts, shadows, radius)
 * - `themeName`: The string key ("light" | "dark") — useful for conditional rendering
 * - `setTheme`: Imperatively switch to a named theme
 * - `toggleTheme`: Convenience toggler that flips between light and dark
 */
interface ThemeContextValue {
  theme: Theme;
  themeName: string;
  setTheme: (name: string) => void;
  toggleTheme: () => void;
}

// Context starts undefined so we can detect misuse (consuming outside a provider).
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

// localStorage key for persisting the user's explicit theme choice across sessions.
const STORAGE_KEY = 'yenmo-theme';

/**
 * Convert a camelCase string to kebab-case for CSS custom property names.
 * e.g. "cardForeground" -> "card-foreground"
 *
 * This is necessary because Theme objects use camelCase keys for JS ergonomics,
 * but CSS custom properties follow kebab-case convention (--card-foreground).
 */
function camelToKebab(str: string): string {
  return str.replace(/([A-Z])/g, '-$1').toLowerCase();
}

/**
 * Apply all CSS custom properties from a Theme object onto the document root (<html>).
 *
 * This function bridges the gap between our JSON theme definitions and the CSS
 * variable system that Tailwind and our custom styles consume. By setting properties
 * on document.documentElement, every component in the tree can reference them via
 * var(--color-name) without prop drilling or context reads.
 *
 * Categories applied:
 *   - Colors: All key-value pairs from theme.colors (e.g., --background, --foreground)
 *   - Fonts: Three font stacks (sans, serif, mono) for consistent typography
 *   - Radius: Single border-radius token for uniform rounding across components
 *   - Shadows: Named shadow values (e.g., --shadow-sm, --shadow-md)
 *   - Dark class: Toggles Tailwind's `dark:` variant by adding/removing the `dark`
 *     class on <html>. This is the "class" strategy for Tailwind dark mode.
 */
function applyTheme(theme: Theme): void {
  const root = document.documentElement;

  // Colors — iterate all color tokens and set as CSS variables
  for (const [key, value] of Object.entries(theme.colors)) {
    root.style.setProperty(`--${camelToKebab(key)}`, value);
  }

  // Fonts — three tiers matching Tailwind's font-sans/serif/mono utilities
  root.style.setProperty('--font-sans', theme.fonts.sans);
  root.style.setProperty('--font-serif', theme.fonts.serif);
  root.style.setProperty('--font-mono', theme.fonts.mono);

  // Radius — single token so all rounded corners are consistent
  root.style.setProperty('--radius', theme.radius);

  // Shadows — named elevation levels
  for (const [key, value] of Object.entries(theme.shadows)) {
    root.style.setProperty(`--shadow-${key}`, value);
  }

  // Toggle Tailwind's dark class on the root element.
  // This enables all `dark:` variant utilities throughout the app.
  if (theme.name === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

/**
 * Detect the user's OS-level color scheme preference via the
 * `prefers-color-scheme` media query.
 *
 * Returns 'light' as a safe default for SSR environments where `window`
 * is unavailable (though this app is SPA-only, the guard is defensive).
 */
function getSystemTheme(): string {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

/**
 * Determine the initial theme name on app load.
 *
 * Priority order:
 *   1. Persisted user choice in localStorage (if it maps to a valid theme)
 *   2. OS-level preference via prefers-color-scheme media query
 *
 * This runs once during useState initialization, so it must be synchronous.
 */
function getInitialThemeName(): string {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem(STORAGE_KEY);
  // Only use stored value if it's a key that exists in the themes map —
  // guards against stale/corrupted localStorage entries.
  if (stored && themes[stored]) return stored;
  return getSystemTheme();
}

interface ThemeProviderProps {
  children: ReactNode;
}

/**
 * ThemeProvider — Context provider that manages theme state for the entire app.
 *
 * Responsibilities:
 *   1. Holds the current theme name in React state
 *   2. Resolves the name to a full Theme object from the themes map
 *   3. Applies CSS custom properties to the DOM whenever the theme changes
 *   4. Persists the user's choice to localStorage for cross-session memory
 *   5. Listens for OS-level preference changes and follows them — but only
 *      if the user hasn't made an explicit choice (respects user agency)
 *
 * This component should wrap the entire app tree (placed above the router)
 * so all components can access theme values via the useTheme() hook.
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  // Initialize from localStorage or system preference (see getInitialThemeName).
  const [themeName, setThemeName] = useState<string>(getInitialThemeName);

  // Resolve the name to a full theme object. Falls back to light theme if
  // the name somehow doesn't match (defensive, shouldn't happen in practice).
  const theme = themes[themeName] ?? themes.light;

  // Apply CSS custom properties to the DOM whenever the resolved theme changes.
  // This is an effect (not inline) because it mutates the DOM — a side effect
  // that should be synchronized with React's commit phase.
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Persist the theme name to localStorage so it survives page reloads and
  // new sessions. Runs on every theme change.
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, themeName);
  }, [themeName]);

  // Listen for OS-level color scheme changes (e.g., macOS auto dark mode at sunset).
  // Only auto-follow the system if the user hasn't stored an explicit preference.
  // This respects user agency: if they manually picked "light", we don't override
  // it when the OS switches to dark mode.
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

  // Validates that the requested theme name exists before applying it.
  // Silently ignores invalid names — no error thrown, no state change.
  const setTheme = useCallback((name: string) => {
    if (themes[name]) {
      setThemeName(name);
    }
  }, []);

  // Simple binary toggle between dark and light. If more themes are added
  // later, this would need to cycle through them or be replaced with a picker.
  const toggleTheme = useCallback(() => {
    setThemeName((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Uses createElement instead of JSX to avoid needing a .tsx extension.
  // This is a stylistic choice — the hook file stays as .ts.
  return createElement(
    ThemeContext.Provider,
    { value: { theme, themeName, setTheme, toggleTheme } },
    children,
  );
}

/**
 * useTheme — Consumer hook for accessing theme context.
 *
 * Must be called from within a <ThemeProvider> subtree. Throws a descriptive
 * error if used outside the provider, making misconfiguration immediately
 * obvious during development.
 *
 * @returns { theme, themeName, setTheme, toggleTheme }
 */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
