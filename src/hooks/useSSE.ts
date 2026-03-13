import { useEffect, useRef, useState, useCallback } from 'react';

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

const MAX_LINES = 1000;
const HEARTBEAT_TIMEOUT_MS = 20_000;
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

export function useSSE(url: string) {
  const [lines, setLines] = useState<ParsedLogLine[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const sourceRef = useRef<EventSource | null>(null);
  const lastEventTimeRef = useRef<number>(Date.now());
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retriesRef = useRef(0);
  const unmountedRef = useRef(false);

  const updateLastEventTime = useCallback(() => {
    lastEventTimeRef.current = Date.now();
    setIsConnected(true);
    retriesRef.current = 0; // reset backoff on success
  }, []);

  const addLine = useCallback((line: ParsedLogLine) => {
    setLines((prev) => {
      const next = [line, ...prev];
      return next.length > MAX_LINES ? next.slice(0, MAX_LINES) : next;
    });
  }, []);

  const scheduleReconnect = useCallback((connectFn: () => void) => {
    if (unmountedRef.current) return;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);

    const delay = Math.min(
      RECONNECT_BASE_MS * Math.pow(2, retriesRef.current),
      RECONNECT_MAX_MS
    );
    retriesRef.current += 1;

    reconnectTimerRef.current = setTimeout(() => {
      if (!unmountedRef.current) connectFn();
    }, delay);
  }, []);

  const connect = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.close();
    }

    const es = new EventSource(url);
    sourceRef.current = es;

    es.addEventListener('init', (e) => {
      updateLastEventTime();
      try {
        const payload = JSON.parse(e.data) as { lines: ParsedLogLine[] };
        setLines(payload.lines.slice().reverse());
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener('log', (e) => {
      updateLastEventTime();
      try {
        const line = JSON.parse(e.data) as ParsedLogLine;
        addLine(line);
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener('truncate', (e) => {
      updateLastEventTime();
      try {
        const payload = JSON.parse(e.data) as { lines: ParsedLogLine[] };
        // File was truncated/rotated — replace all lines with new content
        setLines(payload.lines.slice().reverse());
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener('heartbeat', () => {
      updateLastEventTime();
    });

    es.onopen = () => {
      updateLastEventTime();
    };

    es.onerror = () => {
      setIsConnected(false);
      es.close();
      sourceRef.current = null;
      scheduleReconnect(connect);
    };
  }, [url, updateLastEventTime, addLine, scheduleReconnect]);

  // Heartbeat watchdog: if no event in 20s, mark disconnected and force reconnect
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
    }, 5_000);

    return () => {
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
      }
    };
  }, [connect, scheduleReconnect]);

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
