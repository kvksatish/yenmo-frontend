import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Shape of a single parsed log line as delivered by the backend SSE stream.
 *
 * The backend parses raw log text and extracts structured fields (timestamp, level,
 * module, function, message). If parsing fails, `isStructured` is false and only
 * `raw` is populated. The `id` is a unique key used for React list rendering, and
 * `lineNumber` reflects the line's position in the original log file so the UI can
 * display gutter numbers that match the source.
 */
export interface ParsedLogLine {
  id: string;
  timestamp?: string;
  level?: string;
  module?: string;
  function?: string;
  message?: string;
  raw: string;
  isStructured: boolean;
  lineNumber: number;
}

// Cap the in-memory line buffer to prevent unbounded memory growth.
// 1000 lines is a reasonable default — old lines get evicted FIFO style
// (newest-first array, so we slice from the end).
const MAX_LINES = 1000;

// If we receive no events (including heartbeats) for this long, assume the
// connection is dead. The backend sends heartbeats every ~10s, so 20s gives
// a comfortable margin before declaring a stale connection.
const HEARTBEAT_TIMEOUT_MS = 20_000;

// Exponential backoff parameters for reconnection.
// Starts at 1s, doubles each attempt, capped at 30s. This prevents
// hammering the server during outages while still recovering quickly
// from brief network blips.
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

/**
 * useSSE — Server-Sent Events hook for real-time log streaming.
 *
 * This is the most critical data hook in the application. It manages:
 *   1. EventSource lifecycle (open, close, reconnect)
 *   2. Parsing of four SSE event types: `init`, `log`, `truncate`, `heartbeat`
 *   3. Exponential backoff reconnection on errors or stale connections
 *   4. A heartbeat watchdog that detects silent connection drops
 *   5. Bounded line buffer (newest-first) capped at MAX_LINES
 *
 * Data flow:
 *   Backend -> EventSource -> event listeners -> addLine/setLines -> React state
 *   -> consumers (Home.tsx) re-render with fresh `lines` array.
 *
 * Design decisions:
 *   - Lines are stored newest-first (prepended) so the UI can render them in
 *     reverse-chronological order without sorting.
 *   - Refs are used for mutable values (timers, retry count, unmount flag) to
 *     avoid re-triggering useCallback/useEffect dependency chains.
 *   - The hook exposes `setLines` directly so the consumer could clear lines
 *     or inject synthetic entries if needed in the future.
 *
 * @param url - The full SSE endpoint URL (e.g., "http://localhost:3001/api/events")
 * @returns { lines, setLines, isConnected, addLine }
 */
export function useSSE(url: string) {
  // The main line buffer — newest lines at index 0.
  const [lines, setLines] = useState<ParsedLogLine[]>([]);

  // Reactive connection status that drives the Header's green/red indicator.
  const [isConnected, setIsConnected] = useState(false);

  // --- Refs for mutable state that should NOT trigger re-renders ---

  // Holds the active EventSource instance so we can close it on cleanup or reconnect.
  const sourceRef = useRef<EventSource | null>(null);

  // Timestamp of the last received event (any type). The heartbeat watchdog
  // compares against this to detect stale connections.
  const lastEventTimeRef = useRef<number>(Date.now());

  // Timer ID for the heartbeat watchdog interval (runs every 5s).
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Timer ID for the pending reconnect timeout, so we can cancel it on unmount
  // or if a new reconnect is scheduled before the previous one fires.
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Current retry count for exponential backoff. Reset to 0 on any successful event.
  const retriesRef = useRef(0);

  // Tracks whether the component using this hook has unmounted. Prevents
  // state updates and reconnect attempts after cleanup.
  const unmountedRef = useRef(false);

  /**
   * Called on every successful event to:
   *   1. Record the current time (for heartbeat watchdog comparison)
   *   2. Mark connection as live
   *   3. Reset the retry counter so the next failure starts backoff from 1s
   */
  const updateLastEventTime = useCallback(() => {
    lastEventTimeRef.current = Date.now();
    setIsConnected(true);
    retriesRef.current = 0; // reset backoff on success
  }, []);

  /**
   * Prepend a single log line to the buffer, enforcing the MAX_LINES cap.
   *
   * Uses functional setState to avoid stale closures — important because
   * this callback is captured in the EventSource listener closure and may
   * fire many times between React renders.
   */
  const addLine = useCallback((line: ParsedLogLine) => {
    setLines((prev) => {
      const next = [line, ...prev];
      // Evict oldest lines if we exceed the cap. Since newest is at index 0,
      // slicing to MAX_LINES drops the oldest entries at the tail.
      return next.length > MAX_LINES ? next.slice(0, MAX_LINES) : next;
    });
  }, []);

  /**
   * Schedule a reconnection attempt with exponential backoff.
   *
   * The delay doubles with each consecutive failure:
   *   attempt 0 -> 1s, attempt 1 -> 2s, attempt 2 -> 4s, ... capped at 30s.
   *
   * Clears any previously scheduled reconnect to avoid duplicate timers.
   * Bails out immediately if the component has unmounted.
   *
   * @param connectFn - The connect() function to call after the delay
   */
  const scheduleReconnect = useCallback((connectFn: () => void) => {
    if (unmountedRef.current) return;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);

    // Exponential backoff: base * 2^retries, capped at max
    const delay = Math.min(
      RECONNECT_BASE_MS * Math.pow(2, retriesRef.current),
      RECONNECT_MAX_MS
    );
    retriesRef.current += 1;

    reconnectTimerRef.current = setTimeout(() => {
      if (!unmountedRef.current) connectFn();
    }, delay);
  }, []);

  /**
   * Establish (or re-establish) the SSE connection.
   *
   * Creates a new EventSource and wires up listeners for four custom event types:
   *
   *   `init`      — Sent once on connection. Contains the initial batch of lines
   *                  (the tail of the current log file). We reverse them because the
   *                  backend sends oldest-first but we store newest-first.
   *
   *   `log`       — A single new log line appended to the file in real time.
   *
   *   `truncate`  — The log file was truncated or rotated (e.g., logrotate).
   *                  The backend re-reads the file and sends a fresh batch. We
   *                  replace the entire line buffer rather than appending, so the
   *                  UI doesn't show stale data from the old file.
   *
   *   `heartbeat` — Keep-alive ping from the backend (every ~10s). Carries no data
   *                  but resets the watchdog timer to prevent false disconnects.
   *
   * On error (network drop, server restart), the EventSource is closed and a
   * reconnect is scheduled via exponential backoff.
   */
  const connect = useCallback(() => {
    // Close any existing connection before opening a new one to prevent
    // duplicate streams and event listener leaks.
    if (sourceRef.current) {
      sourceRef.current.close();
    }

    const es = new EventSource(url);
    sourceRef.current = es;

    // --- Initial batch: populate the UI with existing log tail ---
    es.addEventListener('init', (e) => {
      updateLastEventTime();
      try {
        const payload = JSON.parse(e.data) as { lines: ParsedLogLine[] };
        // Backend sends lines oldest-first; reverse to newest-first for our buffer.
        setLines(payload.lines.slice().reverse());
      } catch {
        // Malformed JSON — silently ignore. The stream will continue
        // delivering individual `log` events regardless.
      }
    });

    // --- Individual log line: prepend to buffer ---
    es.addEventListener('log', (e) => {
      updateLastEventTime();
      try {
        const line = JSON.parse(e.data) as ParsedLogLine;
        addLine(line);
      } catch {
        // Ignore parse errors for individual lines — non-fatal.
      }
    });

    // --- File truncation/rotation: replace entire buffer ---
    es.addEventListener('truncate', (e) => {
      updateLastEventTime();
      try {
        const payload = JSON.parse(e.data) as { lines: ParsedLogLine[] };
        // Full replacement — the old file content is gone, so discard our buffer
        // and show the new file's content instead.
        setLines(payload.lines.slice().reverse());
      } catch {
        // Ignore parse errors — the next `log` event will still work.
      }
    });

    // --- Heartbeat: keep-alive with no data payload ---
    es.addEventListener('heartbeat', () => {
      updateLastEventTime();
    });

    // --- Connection opened successfully ---
    es.onopen = () => {
      updateLastEventTime();
    };

    // --- Connection error: close and schedule reconnect ---
    // EventSource errors fire on network failures, server closes, and CORS issues.
    // The browser's built-in EventSource auto-reconnect is unreliable across
    // browsers, so we handle reconnection ourselves with backoff.
    es.onerror = () => {
      setIsConnected(false);
      es.close();
      sourceRef.current = null;
      scheduleReconnect(connect);
    };
  }, [url, updateLastEventTime, addLine, scheduleReconnect]);

  // --- Heartbeat watchdog ---
  // Polls every 5 seconds to check if the last event was received within the
  // HEARTBEAT_TIMEOUT_MS window. This catches "zombie" connections where the TCP
  // socket stays open but the server has stopped sending data (e.g., server-side
  // crash without a clean TCP close). In that scenario, EventSource.onerror never
  // fires, so the watchdog is our safety net.
  useEffect(() => {
    heartbeatTimerRef.current = setInterval(() => {
      if (Date.now() - lastEventTimeRef.current > HEARTBEAT_TIMEOUT_MS) {
        setIsConnected(false);
        // Force reconnect if the connection went stale
        if (sourceRef.current) {
          sourceRef.current.close();
          sourceRef.current = null;
          scheduleReconnect(connect);
        }
      }
    }, 5_000); // Check every 5s — frequent enough to detect staleness quickly
               // without being wasteful.

    return () => {
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
      }
    };
  }, [connect, scheduleReconnect]);

  // --- Lifecycle: connect on mount, clean up on unmount ---
  // The unmountedRef flag is critical here: it prevents post-unmount state updates
  // (which cause React warnings) and stops the reconnect timer from firing after
  // the component is gone.
  useEffect(() => {
    unmountedRef.current = false;
    connect();
    return () => {
      unmountedRef.current = true;
      sourceRef.current?.close();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, [connect]);

  return { lines, setLines, isConnected, addLine };
}
