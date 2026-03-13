# Yenmo Real-Time Log Viewer

> A web-based `tail -f` replacement built for non-technical business users who need to monitor log files in real time.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Why This Exists

Tailing log files with `tail -f` or `grep` is second nature for developers, but non-technical team members need to monitor production logs too. Yenmo provides a clean, feed-style interface where the latest log lines appear at the top -- just like Slack, email, or a social media timeline. No terminal, no SSH, no context switching.

## Screenshots

| Light Mode | Dark Mode |
|:---:|:---:|
| ![Light mode screenshot](docs/screenshots/light-mode.png) | ![Dark mode screenshot](docs/screenshots/dark-mode.png) |

## Quick Start

```bash
git clone <repo-url>
cd frontend
npm install --legacy-peer-deps
echo "VITE_API_URL=http://localhost:3001" > .env
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The dev server proxies `/api` requests to the backend at `localhost:3001`, so make sure the [backend](../backend/) is running.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 |
| Build Tool | Vite 8 |
| Language | TypeScript 5.9 |
| Styling | Tailwind CSS v4 |
| Components | shadcn/ui (Button, Card) |
| Icons | Lucide React |
| Fonts | Geist Variable |
| Testing | Vitest + React Testing Library |
| Linting | ESLint 9 + typescript-eslint |

## Features

### Real-Time SSE Streaming

Server-Sent Events deliver log lines from the backend the instant they are written to disk. No polling, no WebSocket overhead -- just a lightweight, unidirectional stream using the browser's native `EventSource` API.

### Structured Log Parsing with Level Badges

The backend parses each log line into structured JSON (timestamp, level, module, function, message). The frontend renders color-coded level badges:

- **INFO** -- green
- **WARN** -- amber
- **ERROR** -- red
- **DEBUG** -- blue

Unstructured lines pass through as raw text with line numbers.

### Search with Highlight

Full-text, case-insensitive search across all log fields. Matching text is highlighted in yellow. Non-matching lines are filtered out entirely so you can focus on what matters. Input is debounced at 150ms to keep the UI responsive.

### Pause / Resume

Pause the stream to read a specific section without it scrolling away. New lines continue to buffer silently in a ref (zero re-renders while paused), and a badge on the Resume button shows how many lines are waiting. On resume, all buffered lines flush into the display instantly.

### Follow Mode

When enabled, the viewport automatically scrolls to the newest line as it arrives. Disable follow mode to scroll freely through history without interruption. Uses `requestAnimationFrame` for smooth scrolling.

### Dark / Light Theme

Toggle between dark and light themes with the sun/moon button in the header. The app respects your system preference (`prefers-color-scheme`) on first visit and persists your choice in `localStorage`.

### Auto-Reconnect with Exponential Backoff

If the SSE connection drops, the client reconnects automatically with exponential backoff (1s, 2s, 4s, ... up to 30s). A heartbeat watchdog detects stale connections within 20 seconds even when `EventSource` reports no error.

### File Truncation / Rotation Support

When a log file is truncated or rotated (common with `logrotate`), the backend detects the file size decrease, resets its read offset, and sends a `truncate` event. The frontend replaces all displayed lines with the new content -- no manual refresh needed.

### Connection Status Indicator

A live/disconnected indicator in the header shows connection health in real time. The green pulsing dot means data is flowing; a red dot means the connection is down and reconnection is in progress.

## Installation

### Prerequisites

- **Node.js 22+** (LTS recommended)
- **npm 10+**
- The Yenmo [backend](../backend/) running on port 3001

### Install Dependencies

```bash
npm install --legacy-peer-deps
```

> The `--legacy-peer-deps` flag is required due to peer dependency resolution between React 19 and some packages.

### Environment Variables

Create a `.env` file in the project root:

```env
VITE_API_URL=http://localhost:3001
```

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:3001` | Base URL of the Yenmo backend API. Used at build time by Vite. |

### Run the Dev Server

```bash
npm run dev
```

The Vite dev server starts on [http://localhost:5173](http://localhost:5173) and proxies all `/api` requests to the backend at `http://localhost:3001`.

### Run with the Backend

In one terminal, start the backend:

```bash
cd ../backend
npm run dev
```

In another terminal, start the frontend:

```bash
cd ../frontend
npm run dev
```

## Project Structure

```
src/
├── __tests__/           # Test files (8 suites, 98 tests)
├── components/
│   ├── ui/              # shadcn/ui primitives (Button, Card)
│   ├── Header.tsx       # Logo, theme toggle, connection status indicator
│   ├── Toolbar.tsx      # Search input, pause/resume, follow mode
│   ├── LogViewer.tsx    # Scrollable log container with search filtering
│   ├── LogLine.tsx      # Single log line — level badge, highlighting, memo'd
│   └── StatusBar.tsx    # Line count, last updated timestamp, stream status
├── hooks/
│   ├── useSSE.ts        # SSE connection, parsing, reconnect, heartbeat watchdog
│   └── useTheme.ts      # Theme context provider, toggle, system preference detection
├── pages/
│   └── Home.tsx         # Main page — composes all components, manages pause/follow state
├── themes/
│   ├── types.ts         # Theme interface (colors, fonts, radius, shadows)
│   ├── light.json       # Light theme definition
│   ├── dark.json        # Dark theme definition
│   └── index.ts         # Theme registry
├── styles/
│   └── index.css        # Tailwind v4 imports, CSS custom properties, log line animations
├── lib/                 # Utility functions (cn helper for class merging)
├── App.tsx              # Router setup
└── main.tsx             # Entry point
```

## Testing

### Run Tests

```bash
npm test
```

### Watch Mode

```bash
npm run test:watch
```

### Coverage Summary

**98 tests across 8 suites**, all passing.

| Suite | What It Tests |
|-------|--------------|
| `useSSE` | EventSource lifecycle, init/log/heartbeat event handling, max line cap (1000), exponential backoff reconnect, cleanup on unmount |
| `Header` | Logo rendering, theme toggle button, connection status indicator (live/disconnected states) |
| `Toolbar` | Search input with 150ms debounce, pause/resume toggle, follow mode toggle, buffered line count badge |
| `LogLine` | Structured and unstructured line rendering, level badge colors (INFO/WARN/ERROR/DEBUG), search term highlighting with `<mark>` tags |
| `LogViewer` | Newest-first ordering, search filtering, empty state messages ("Waiting for log events..." / "No lines match your search.") |
| `StatusBar` | Line count with locale formatting, last updated timestamp, streaming/paused status dot |
| `Home` | Full component composition, SSE integration, pause buffer flow, follow mode behavior |
| `App` | Router rendering, route matching |

## Theming

Yenmo uses a **JSON-based modular theming system**. Each theme is a standalone JSON file defining colors, fonts, border radius, and shadow tokens. All tokens are applied as CSS custom properties at runtime -- themes switch instantly without a page reload.

### Theme Interface

Each theme conforms to the `Theme` type:

```typescript
interface Theme {
  name: string;       // e.g. "dark"
  label: string;      // e.g. "Dark"
  colors: {
    background: string;
    foreground: string;
    primary: string;
    primaryForeground: string;
    muted: string;
    mutedForeground: string;
    accent: string;
    card: string;
    border: string;
    // ... 30+ color tokens using oklch values
  };
  fonts: {
    sans: string;     // e.g. '"DM Sans", sans-serif'
    serif: string;
    mono: string;     // e.g. '"Space Mono", monospace'
  };
  radius: string;     // e.g. "0rem"
  shadows: {
    xs: string;
    sm: string;
    md: string;
    lg: string;
    xl: string;
    // ... full shadow scale
  };
}
```

### Adding a New Theme

1. **Copy an existing theme** as your starting point:

   ```bash
   cp src/themes/light.json src/themes/solarized.json
   ```

2. **Edit the token values** in your new JSON file -- adjust colors, fonts, radius, and shadows.

3. **Register the theme** in `src/themes/index.ts`:

   ```typescript
   import solarizedTheme from './solarized.json';

   export const themes: Record<string, Theme> = {
     light: lightTheme as Theme,
     dark: darkTheme as Theme,
     solarized: solarizedTheme as Theme,
   };
   ```

4. The `useTheme` hook's `toggleTheme` function cycles between registered themes. Your choice is persisted to `localStorage` under the key `yenmo-theme`.

## Architecture

### SSE Transport

The `useSSE` hook manages the entire streaming lifecycle:

1. **Connect** -- opens an `EventSource` to `/api/events`
2. **Init** -- receives the last N lines as a batch on first connection
3. **Stream** -- receives individual `log` events as new lines are written to disk
4. **Heartbeat** -- server sends a heartbeat every 15s; client checks every 5s with a 20s tolerance window
5. **Reconnect** -- on error or stale heartbeat, reconnects with exponential backoff (1s base, 30s cap)
6. **Truncate** -- replaces all displayed lines when the backend detects log file rotation

### Display Model

- **Newest-first**: new lines prepend at the top of the list (feed-style, not terminal-style)
- **Max 1000 lines**: oldest lines are trimmed from the bottom to keep memory bounded
- **Pause buffering**: while paused, incoming lines accumulate in a `useRef` buffer (zero re-renders) and flush on resume
- **Search**: 150ms debounced, case-insensitive, filters out non-matching lines entirely

### Component Hierarchy

```
App
└── Home
    ├── Header          — logo, theme toggle, connection status
    ├── Toolbar         — search, pause/resume, follow mode
    ├── LogViewer       — scrollable log container, search filtering
    │   └── LogLine[]   — individual log entries (React.memo)
    └── StatusBar       — line count, last updated, stream status
```

### Performance Characteristics

| Technique | Purpose |
|-----------|---------|
| `React.memo` on `LogLine` | Prevents re-rendering unchanged lines |
| `requestAnimationFrame` | Smooth follow-mode scroll adjustments |
| 150ms search debounce | Avoids layout thrashing during fast typing |
| Max 1000 DOM nodes | No virtual scrolling needed -- well within browser limits |
| CSS `@keyframes` | New line fade-in animation (0.25s ease-out) |
| `useRef` pause buffer | Zero re-renders while the stream is paused |

## Build and Deploy

### Production Build

```bash
npm run build
```

This runs TypeScript type checking (`tsc -b`) followed by the Vite production build. Output goes to `dist/`.

### Preview Locally

```bash
npm run preview
```

## CI/CD

The project uses **Gitea Actions** for continuous integration and deployment, defined in `.gitea/workflows/ci.yaml`. The pipeline is triggered on version tag pushes (`v*`).

### Pipeline Overview

```
Tag push (v*)
  │
  ├─ Build Job
  │   ├── Checkout code
  │   ├── Setup Node.js 22
  │   ├── Install dependencies (npm install --legacy-peer-deps)
  │   ├── TypeScript typecheck (tsc --noEmit)
  │   └── Run test suite (vitest run)
  │
  └─ Deploy Job (runs after build passes)
      ├── Checkout code
      ├── Setup Node.js 22
      ├── Install dependencies
      ├── Production build (npm run build) with VITE_API_URL from secrets
      ├── Add SPA fallback redirect (/* → /index.html 200) to dist/_redirects
      ├── Determine deploy environment from tag name
      └── Deploy to Cloudflare Pages via Wrangler
```

### Deployment Target

| Component | Service |
|-----------|---------|
| Hosting | **Cloudflare Pages** |
| Deploy tool | **Wrangler** (`npx wrangler@latest pages deploy`) |
| SPA routing | `dist/_redirects` fallback (`/* /index.html 200`) |
| Build output | `dist/` directory |

### Environment-Based Deployment

The pipeline inspects the tag name to determine which Cloudflare Pages environment to deploy to:

| Tag Pattern | Example | Cloudflare Branch | Environment |
|-------------|---------|-------------------|-------------|
| `v*` (no suffix) | `v1.2.0` | `main` | Production |
| `v*-dev` | `v1.2.0-dev` | `dev` | Preview |

### Secrets Required

| Secret | Purpose |
|--------|---------|
| `VITE_API_URL` | Backend API URL injected at build time |
| `CLOUDFLARE_API_TOKEN` | Authenticates Wrangler with Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID` | Identifies the Cloudflare account |

### Triggering a Deployment

```bash
# Production release
git tag v1.2.0
git push origin v1.2.0

# Preview/dev release
git tag v1.2.0-dev
git push origin v1.2.0-dev
```

## Lighthouse Scores

| Metric | Score |
|--------|:-----:|
| Performance | **99** |
| Accessibility | **95** |
| Best Practices | **96** |
| SEO | **100** |

## Scripts Reference

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `vite` | Start the dev server on port 5173 with HMR |
| `build` | `tsc -b && vite build` | Type check and produce a production build in `dist/` |
| `preview` | `vite preview` | Serve the production build locally for testing |
| `test` | `vitest run` | Run the full test suite (98 tests) |
| `test:watch` | `vitest` | Run tests in watch mode for development |
| `lint` | `eslint .` | Lint all source files with ESLint 9 |

## License

MIT
