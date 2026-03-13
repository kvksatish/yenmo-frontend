import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/hooks/useTheme';
import Home from '@/pages/Home';

/**
 * App — Root component that sets up the provider tree and routing.
 *
 * Provider hierarchy (outermost to innermost):
 *   1. ThemeProvider — Makes theme context available to all components.
 *      Placed outside the router so theme persists across route changes.
 *   2. BrowserRouter — Enables client-side routing with the History API.
 *
 * Currently there is only one route ("/") pointing to Home. The router is
 * included now so additional pages (e.g., settings, multi-file viewer) can
 * be added without restructuring the component tree.
 */
export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          {/* Home is the log viewer page — the only route for now */}
          <Route path="/" element={<Home />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
