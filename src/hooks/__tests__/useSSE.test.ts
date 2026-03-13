import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSSE, type ParsedLogLine } from '@/hooks/useSSE';

// ---------------------------------------------------------------------------
// Mock EventSource
// ---------------------------------------------------------------------------

type EventSourceListener = (event: MessageEvent) => void;

class MockEventSource {
  static instances: MockEventSource[] = [];

  url: string;
  listeners: Record<string, EventSourceListener[]> = {};
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventSourceListener) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(listener);
  }

  removeEventListener(type: string, listener: EventSourceListener) {
    this.listeners[type] = (this.listeners[type] || []).filter(
      (l) => l !== listener
    );
  }

  close() {
    this.closed = true;
  }

  // Test helpers
  simulateOpen() {
    this.onopen?.();
  }

  simulateEvent(type: string, data: unknown) {
    const event = new MessageEvent(type, {
      data: JSON.stringify(data),
    });
    (this.listeners[type] || []).forEach((l) => l(event));
  }

  simulateError() {
    this.onerror?.();
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeLine(overrides: Partial<ParsedLogLine> = {}): ParsedLogLine {
  return {
    id: `line-${Math.random().toString(36).slice(2)}`,
    raw: 'raw log text',
    isStructured: false,
    lineNumber: 1,
    ...overrides,
  };
}

function latestES(): MockEventSource {
  return MockEventSource.instances[MockEventSource.instances.length - 1];
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('useSSE', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('creates an EventSource with the given URL', () => {
    renderHook(() => useSSE('/api/events'));

    expect(MockEventSource.instances).toHaveLength(1);
    expect(latestES().url).toBe('/api/events');
  });

  it('starts with empty lines and disconnected state', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    expect(result.current.lines).toEqual([]);
    expect(result.current.isConnected).toBe(false);
  });

  it('marks connected on EventSource open', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      latestES().simulateOpen();
    });

    expect(result.current.isConnected).toBe(true);
  });

  // -------------------------------------------------------------------------
  // init event
  // -------------------------------------------------------------------------

  it('handles init event — sets lines reversed (newest first)', () => {
    const { result } = renderHook(() => useSSE('/api/events'));
    const lines = [
      makeLine({ id: 'a', lineNumber: 1 }),
      makeLine({ id: 'b', lineNumber: 2 }),
      makeLine({ id: 'c', lineNumber: 3 }),
    ];

    act(() => {
      latestES().simulateEvent('init', { lines });
    });

    expect(result.current.lines).toHaveLength(3);
    // reversed order: c, b, a
    expect(result.current.lines[0].id).toBe('c');
    expect(result.current.lines[1].id).toBe('b');
    expect(result.current.lines[2].id).toBe('a');
    expect(result.current.isConnected).toBe(true);
  });

  it('ignores init event with invalid JSON', () => {
    const { result } = renderHook(() => useSSE('/api/events'));
    const es = latestES();

    // Manually fire a bad event
    const event = new MessageEvent('init', { data: 'not json' });
    act(() => {
      (es.listeners['init'] || []).forEach((l) => l(event));
    });

    expect(result.current.lines).toEqual([]);
  });

  // -------------------------------------------------------------------------
  // log event
  // -------------------------------------------------------------------------

  it('handles log event — prepends new line', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      latestES().simulateEvent('log', makeLine({ id: 'first' }));
    });
    act(() => {
      latestES().simulateEvent('log', makeLine({ id: 'second' }));
    });

    expect(result.current.lines).toHaveLength(2);
    expect(result.current.lines[0].id).toBe('second');
    expect(result.current.lines[1].id).toBe('first');
  });

  it('ignores log event with invalid JSON', () => {
    const { result } = renderHook(() => useSSE('/api/events'));
    const es = latestES();

    const event = new MessageEvent('log', { data: '{bad' });
    act(() => {
      (es.listeners['log'] || []).forEach((l) => l(event));
    });

    expect(result.current.lines).toEqual([]);
  });

  // -------------------------------------------------------------------------
  // MAX_LINES cap
  // -------------------------------------------------------------------------

  it('caps lines at MAX_LINES (1000)', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      const initLines = Array.from({ length: 1000 }, (_, i) =>
        makeLine({ id: `init-${i}`, lineNumber: i })
      );
      latestES().simulateEvent('init', { lines: initLines });
    });

    expect(result.current.lines).toHaveLength(1000);

    // Add one more via log event
    act(() => {
      latestES().simulateEvent('log', makeLine({ id: 'overflow' }));
    });

    expect(result.current.lines).toHaveLength(1000);
    expect(result.current.lines[0].id).toBe('overflow');
  });

  // -------------------------------------------------------------------------
  // Heartbeat detection (RISK #8)
  // -------------------------------------------------------------------------

  it('marks connected when heartbeat event arrives', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      latestES().simulateOpen();
    });
    expect(result.current.isConnected).toBe(true);

    // Simulate error to disconnect
    act(() => {
      latestES().simulateError();
    });
    expect(result.current.isConnected).toBe(false);

    // Heartbeat reconnects status
    act(() => {
      const event = new MessageEvent('heartbeat', { data: '' });
      (latestES().listeners['heartbeat'] || []).forEach((l) => l(event));
    });
    expect(result.current.isConnected).toBe(true);
  });

  it('marks disconnected after 20s of no events (heartbeat watchdog)', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      latestES().simulateOpen();
    });
    expect(result.current.isConnected).toBe(true);

    // Fast-forward 25 seconds (watchdog checks every 5s)
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(result.current.isConnected).toBe(false);
  });

  it('stays connected if events arrive within 20s window', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      latestES().simulateOpen();
    });

    // Advance 10s, then send a log event
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    act(() => {
      latestES().simulateEvent('log', makeLine({ id: 'keep-alive' }));
    });

    // Advance another 15s (total 25s from start, but only 15s from last event)
    act(() => {
      vi.advanceTimersByTime(15_000);
    });

    expect(result.current.isConnected).toBe(true);

    // Advance 10 more seconds (now 25s from last event)
    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(result.current.isConnected).toBe(false);
  });

  // -------------------------------------------------------------------------
  // Error handling
  // -------------------------------------------------------------------------

  it('sets isConnected false on EventSource error', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    act(() => {
      latestES().simulateOpen();
    });
    expect(result.current.isConnected).toBe(true);

    act(() => {
      latestES().simulateError();
    });
    expect(result.current.isConnected).toBe(false);
  });

  // -------------------------------------------------------------------------
  // Cleanup
  // -------------------------------------------------------------------------

  it('closes EventSource on unmount', () => {
    const { unmount } = renderHook(() => useSSE('/api/events'));
    const es = latestES();

    expect(es.closed).toBe(false);
    unmount();
    expect(es.closed).toBe(true);
  });

  it('clears heartbeat interval on unmount', () => {
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    const { unmount } = renderHook(() => useSSE('/api/events'));
    unmount();

    expect(clearIntervalSpy).toHaveBeenCalled();
    clearIntervalSpy.mockRestore();
  });

  // -------------------------------------------------------------------------
  // Truncate event (RISK — SSE truncate)
  // -------------------------------------------------------------------------

  it('handles truncate event — clears existing lines and replaces with new content', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    // First, populate with some lines via init
    act(() => {
      const initLines = [
        makeLine({ id: 'old-a', lineNumber: 1 }),
        makeLine({ id: 'old-b', lineNumber: 2 }),
        makeLine({ id: 'old-c', lineNumber: 3 }),
      ];
      latestES().simulateEvent('init', { lines: initLines });
    });

    expect(result.current.lines).toHaveLength(3);

    // Now simulate truncate with new content
    act(() => {
      const newLines = [
        makeLine({ id: 'new-x', lineNumber: 1 }),
        makeLine({ id: 'new-y', lineNumber: 2 }),
      ];
      latestES().simulateEvent('truncate', { lines: newLines });
    });

    // Old lines should be gone, only new lines remain (reversed)
    expect(result.current.lines).toHaveLength(2);
    expect(result.current.lines[0].id).toBe('new-y');
    expect(result.current.lines[1].id).toBe('new-x');
  });

  it('handles truncate event with empty lines array', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    // Populate first
    act(() => {
      latestES().simulateEvent('log', makeLine({ id: 'existing' }));
    });
    expect(result.current.lines).toHaveLength(1);

    // Truncate with empty content
    act(() => {
      latestES().simulateEvent('truncate', { lines: [] });
    });

    expect(result.current.lines).toHaveLength(0);
  });

  it('ignores truncate event with invalid JSON', () => {
    const { result } = renderHook(() => useSSE('/api/events'));

    // Populate first
    act(() => {
      latestES().simulateEvent('log', makeLine({ id: 'existing' }));
    });
    expect(result.current.lines).toHaveLength(1);

    // Bad truncate event
    const es = latestES();
    const event = new MessageEvent('truncate', { data: 'not json' });
    act(() => {
      (es.listeners['truncate'] || []).forEach((l) => l(event));
    });

    // Lines should remain unchanged
    expect(result.current.lines).toHaveLength(1);
    expect(result.current.lines[0].id).toBe('existing');
  });

  // -------------------------------------------------------------------------
  // Auto-reconnect with exponential backoff
  // -------------------------------------------------------------------------

  it('schedules a reconnect on EventSource error', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    renderHook(() => useSSE('/api/events'));
    const es = latestES();

    act(() => {
      es.simulateOpen();
    });

    const callsBefore = setTimeoutSpy.mock.calls.length;

    act(() => {
      es.simulateError();
    });

    // A new setTimeout should have been called for reconnect
    const callsAfter = setTimeoutSpy.mock.calls.length;
    expect(callsAfter).toBeGreaterThan(callsBefore);

    setTimeoutSpy.mockRestore();
  });

  it('uses exponential backoff for reconnect delays (1s, 2s, 4s)', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    renderHook(() => useSSE('/api/events'));

    // First error — delay should be 1000ms (1s * 2^0)
    act(() => {
      latestES().simulateOpen();
    });
    act(() => {
      latestES().simulateError();
    });

    // Find the reconnect setTimeout call (with delay 1000)
    const firstReconnectCall = setTimeoutSpy.mock.calls.find(
      (call) => call[1] === 1000
    );
    expect(firstReconnectCall).toBeDefined();

    // Advance to trigger reconnect, creating a new EventSource
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    // Second error — delay should be 2000ms (1s * 2^1)
    act(() => {
      latestES().simulateError();
    });

    const secondReconnectCall = setTimeoutSpy.mock.calls.find(
      (call) => call[1] === 2000
    );
    expect(secondReconnectCall).toBeDefined();

    // Advance to trigger reconnect again
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Third error — delay should be 4000ms (1s * 2^2)
    act(() => {
      latestES().simulateError();
    });

    const thirdReconnectCall = setTimeoutSpy.mock.calls.find(
      (call) => call[1] === 4000
    );
    expect(thirdReconnectCall).toBeDefined();

    setTimeoutSpy.mockRestore();
  });

  it('caps reconnect delay at 30s max', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    renderHook(() => useSSE('/api/events'));

    // Simulate many consecutive errors to push past 30s cap
    // 2^5 * 1000 = 32000 > 30000, so after 5 retries it should cap
    for (let i = 0; i < 7; i++) {
      act(() => {
        latestES().simulateError();
      });
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
    }

    // All delays should be <= 30000
    const reconnectDelays = setTimeoutSpy.mock.calls
      .map((call) => call[1] as number)
      .filter((d) => d !== undefined && d > 0);

    reconnectDelays.forEach((delay) => {
      expect(delay).toBeLessThanOrEqual(30_000);
    });

    setTimeoutSpy.mockRestore();
  });

  it('resets backoff after successful connection', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    renderHook(() => useSSE('/api/events'));

    // First error triggers retry with 1000ms delay
    act(() => {
      latestES().simulateError();
    });

    // Advance to trigger reconnect
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    // Second error triggers retry with 2000ms delay
    act(() => {
      latestES().simulateError();
    });

    // Advance to trigger reconnect
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Now simulate a successful connection (onopen resets retries via updateLastEventTime)
    act(() => {
      latestES().simulateOpen();
    });

    setTimeoutSpy.mockClear();

    // Next error should go back to 1000ms (retries reset to 0)
    act(() => {
      latestES().simulateError();
    });

    const reconnectCall = setTimeoutSpy.mock.calls.find(
      (call) => call[1] === 1000
    );
    expect(reconnectCall).toBeDefined();

    setTimeoutSpy.mockRestore();
  });

  it('creates a new EventSource on reconnect', () => {
    renderHook(() => useSSE('/api/events'));
    const initialCount = MockEventSource.instances.length;

    act(() => {
      latestES().simulateError();
    });

    // Advance past reconnect delay
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(MockEventSource.instances.length).toBeGreaterThan(initialCount);
  });
});
