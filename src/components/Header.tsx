import { useTheme } from '@/hooks/useTheme';

interface HeaderProps {
  isConnected: boolean;
}

/**
 * Header — Top bar containing the logo, theme toggle, and connection status indicator.
 *
 * This is a presentational component that receives connection state from Home.tsx
 * and reads theme state from the ThemeProvider context. It provides two interactive
 * elements:
 *   1. Theme toggle button: switches between light/dark mode
 *   2. Connection status dot: visual indicator of the SSE stream health
 *
 * The connection indicator uses a layered animation approach:
 *   - Connected: green dot with a pinging ring animation (attention-drawing "live" feel)
 *   - Disconnected: red dot with a pulse animation (signals something needs attention)
 */
export default function Header({ isConnected }: HeaderProps) {
  const { themeName, toggleTheme } = useTheme();

  return (
    <header className="flex items-center justify-between px-6 py-4 bg-background border-b border-border">
      {/* Left side: Logo and app subtitle */}
      <div className="flex items-center gap-3">
        <img src="/logo.svg" alt="Yenmo" className="h-8" width="80" height="32" />
        <span className="text-sm font-medium text-muted-foreground tracking-wide">
          Log Viewer
        </span>
      </div>
      <div className="flex items-center gap-3">
        {/* Theme toggle — shows sun icon in dark mode (to switch to light) and
            moon icon in light mode (to switch to dark). The aria-label updates
            dynamically so screen readers announce the action, not the current state. */}
        <button
          onClick={toggleTheme}
          className="flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label={`Switch to ${themeName === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${themeName === 'dark' ? 'light' : 'dark'} theme`}
        >
          {themeName === 'dark' ? (
            /* Sun icon — shown in dark mode to indicate "click for light" */
            <svg
              className="h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"
              />
            </svg>
          ) : (
            /* Moon icon — shown in light mode to indicate "click for dark" */
            <svg
              className="h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"
              />
            </svg>
          )}
        </button>

        {/* Connection status indicator — two-layer approach for visual impact:
            Layer 1 (outer, conditional): animate-ping creates a radiating ring effect
              when connected, drawing attention to the "live" state.
            Layer 2 (inner, always present): solid colored dot — green when connected,
              red when disconnected. Uses animate-pulse when disconnected to subtly
              indicate the app is trying to reconnect.
            The text label provides explicit state for color-blind users. */}
        <div className="flex items-center gap-2">
          <span
            className={`relative flex h-2.5 w-2.5 ${
              isConnected ? '' : 'animate-pulse'
            }`}
          >
            {isConnected && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                isConnected ? 'bg-green-500' : 'bg-red-500'
              }`}
            />
          </span>
          <span
            className={`text-sm font-medium ${
              isConnected ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {isConnected ? 'Live' : 'Disconnected'}
          </span>
        </div>
      </div>
    </header>
  );
}
