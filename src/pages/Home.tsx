import { useState, useCallback, useRef, useEffect } from 'react';
import { useSSE } from '@/hooks/useSSE';
import type { ParsedLogLine } from '@/hooks/useSSE';
import Header from '@/components/Header';
import Toolbar from '@/components/Toolbar';
import LogViewer from '@/components/LogViewer';
import StatusBar from '@/components/StatusBar';

// Backend API URL — configurable via environment variable for different deployments.
// Falls back to localhost:3001 for local development.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

/**
 * Home — Main page that composes all log viewer components and manages application state.
 *
 * This is the orchestrator component. It wires together the SSE data source with
 * the UI components and manages three pieces of user-controlled state:
 *   - isPaused: whether new log lines are shown or buffered
 *   - followMode: whether the viewer auto-scrolls to the newest line
 *   - searchTerm: the active filter string
 *
 * Architecture overview (top-down data flow):
 *
 *   useSSE(url) -----> lines (raw, real-time)
 *        |
 *        v
 *   Pause logic -----> displayLines (frozen snapshot while paused)
 *        |                      OR
 *        +-----------> lines (pass-through when not paused)
 *        |
 *        v
 *   visibleLines -----> LogViewer (renders with search filtering)
 *
 * Pause buffering strategy:
 *   When paused, we freeze `displayLines` at the moment of pausing and track
 *   new incoming lines in a ref-based buffer. This way:
 *     - The user sees a stable, frozen view they can scroll through and search
 *     - New lines are silently counted (shown as "+N" on the Resume button)
 *     - On resume, the buffer is flushed and displayLines syncs back to live data
 *
 *   We use refs (pauseBufferRef, isPausedRef, prevLinesLengthRef) instead of state
 *   for the buffer internals because:
 *     1. Buffer mutations shouldn't trigger re-renders
 *     2. The isPaused check inside the lines effect needs the latest value without
 *        adding isPaused to the dependency array (which would re-run the effect
 *        on pause toggle, causing incorrect behavior)
 *
 * Layout: Full-height flex column (h-screen) with fixed header/toolbar/statusbar
 * and a flex-1 LogViewer that fills remaining space.
 */
export default function Home() {
  // Connect to the SSE stream. `lines` updates in real-time as events arrive.
  // `isConnected` drives the Header's connection indicator.
  const { lines, isConnected } = useSSE(`${API_URL}/api/events`);

  // --- User-controlled state ---
  const [isPaused, setIsPaused] = useState(false);
  const [followMode, setFollowMode] = useState(true); // Default on: users typically want to see latest logs
  const [searchTerm, setSearchTerm] = useState('');

  // --- Pause buffering internals (refs to avoid re-render churn) ---

  // Accumulates lines received while paused. Cleared on resume.
  const pauseBufferRef = useRef<ParsedLogLine[]>([]);
  // Mirror of isPaused for use inside effects without adding it as a dependency.
  const isPausedRef = useRef(false);
  // Snapshot of displayLines: what the user sees while streaming or the frozen view while paused.
  const [displayLines, setDisplayLines] = useState<ParsedLogLine[]>([]);
  // Tracks the previous lines.length to detect how many new lines arrived since
  // the last effect run. Used to calculate the delta for pause buffering.
  const prevLinesLengthRef = useRef(0);

  // Keep the isPaused ref in sync with state so the lines effect below can
  // read the latest pause state without depending on it.
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Core sync logic: bridge SSE lines to display lines, respecting pause state.
  //
  // When NOT paused: displayLines mirrors SSE lines exactly (pass-through).
  // When paused: new lines (detected by length increase) are added to the buffer
  //   instead of displayLines. The buffer is a ref so this doesn't trigger renders.
  //
  // Why track prevLinesLength instead of diffing arrays?
  //   Because lines are prepended (newest first), the "new" lines are always at
  //   the start of the array. The delta between current and previous length tells
  //   us exactly how many to slice from the front.
  useEffect(() => {
    if (!isPausedRef.current) {
      // Not paused: pass SSE lines straight through to the display
      setDisplayLines(lines);
      prevLinesLengthRef.current = lines.length;
    } else {
      // Paused: detect new lines and buffer them silently
      if (lines.length > prevLinesLengthRef.current) {
        const newCount = lines.length - prevLinesLengthRef.current;
        // New lines are at the front of the array (newest-first ordering)
        const newLines = lines.slice(0, newCount);
        pauseBufferRef.current = [...newLines, ...pauseBufferRef.current];
      }
      prevLinesLengthRef.current = lines.length;
    }
  }, [lines]);

  /**
   * Toggle pause state. On resume (paused -> unpaused), flush the buffer by
   * syncing displayLines to the current live SSE lines. This gives the user
   * an instant catch-up to the present without animation or gradual playback.
   */
  const handleTogglePause = useCallback(() => {
    setIsPaused((prev) => {
      if (prev) {
        // Resuming: clear the buffer and snap displayLines to live data
        pauseBufferRef.current = [];
        setDisplayLines(lines);
        prevLinesLengthRef.current = lines.length;
      }
      return !prev;
    });
  }, [lines]);

  // Simple toggle — no side effects needed.
  const handleToggleFollow = useCallback(() => {
    setFollowMode((prev) => !prev);
  }, []);

  // Receives the debounced search term from Toolbar's internal 150ms debounce.
  const handleSearchChange = useCallback((term: string) => {
    setSearchTerm(term);
  }, []);

  // Choose which lines to render: frozen displayLines when paused, live lines when streaming.
  // This is the final data that flows into LogViewer (which then applies search filtering).
  const visibleLines = isPaused ? displayLines : lines;

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header: logo, theme toggle, connection status (green/red dot) */}
      <Header isConnected={isConnected} />
      {/* Toolbar: search input, pause/resume button (with buffered count), follow toggle */}
      <Toolbar
        isPaused={isPaused}
        onTogglePause={handleTogglePause}
        followMode={followMode}
        onToggleFollow={handleToggleFollow}
        onSearchChange={handleSearchChange}
        bufferedCount={pauseBufferRef.current.length}
      />
      {/* LogViewer: scrollable area showing filtered log lines — flex-1 fills remaining space */}
      <LogViewer
        lines={visibleLines}
        searchTerm={searchTerm}
        followMode={followMode}
      />
      {/* StatusBar: line count, last-updated timestamp, streaming/paused indicator */}
      <StatusBar lineCount={visibleLines.length} isPaused={isPaused} />
    </div>
  );
}
