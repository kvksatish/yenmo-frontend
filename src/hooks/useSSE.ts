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

export function useSSE(url: string) {
  const [lines, setLines] = useState<ParsedLogLine[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const sourceRef = useRef<EventSource | null>(null);
  const lastEventTimeRef = useRef<number>(Date.now());
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const updateLastEventTime = useCallback(() => {
    lastEventTimeRef.current = Date.now();
    setIsConnected(true);
  }, []);

  const addLine = useCallback((line: ParsedLogLine) => {
    setLines((prev) => {
      const next = [line, ...prev];
      return next.length > MAX_LINES ? next.slice(0, MAX_LINES) : next;
    });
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
        // Lines come as oldest-first from server; reverse so newest is first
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

    es.addEventListener('heartbeat', () => {
      updateLastEventTime();
    });

    es.onopen = () => {
      updateLastEventTime();
    };

    es.onerror = () => {
      setIsConnected(false);
    };
  }, [url, updateLastEventTime, addLine]);

  // Heartbeat watchdog: if no event in 20s, mark disconnected
  useEffect(() => {
    heartbeatTimerRef.current = setInterval(() => {
      if (Date.now() - lastEventTimeRef.current > HEARTBEAT_TIMEOUT_MS) {
        setIsConnected(false);
      }
    }, 5_000);

    return () => {
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      sourceRef.current?.close();
    };
  }, [connect]);

  return { lines, setLines, isConnected, addLine };
}
