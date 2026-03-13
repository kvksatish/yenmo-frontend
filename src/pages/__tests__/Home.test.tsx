import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Home from '@/pages/Home';
import { ThemeProvider } from '@/hooks/useTheme';

function renderHome() {
  return render(
    <ThemeProvider>
      <Home />
    </ThemeProvider>
  );
}

// ---------------------------------------------------------------------------
// Mock EventSource globally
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

  removeEventListener() {}

  close() {
    this.closed = true;
  }

  simulateOpen() {
    this.onopen?.();
  }

  simulateEvent(type: string, data: unknown) {
    const event = new MessageEvent(type, {
      data: JSON.stringify(data),
    });
    (this.listeners[type] || []).forEach((l) => l(event));
  }
}

function latestES(): MockEventSource {
  return MockEventSource.instances[MockEventSource.instances.length - 1];
}

describe('Home', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // ---------------------------------------------------------------------------
  // Component composition
  // ---------------------------------------------------------------------------

  it('renders Header component', () => {
    renderHome();

    expect(document.querySelector('img[alt="Yenmo"]')).toBeInTheDocument();
  });

  it('renders Toolbar with search input', () => {
    renderHome();

    expect(
      screen.getByPlaceholderText('Search logs...')
    ).toBeInTheDocument();
  });

  it('renders Pause button', () => {
    renderHome();

    expect(screen.getByText('Pause')).toBeInTheDocument();
  });

  it('renders Follow button', () => {
    renderHome();

    expect(screen.getByText('Follow')).toBeInTheDocument();
  });

  it('renders StatusBar', () => {
    renderHome();

    expect(screen.getByText('0 lines')).toBeInTheDocument();
    expect(screen.getByText('Streaming')).toBeInTheDocument();
  });

  it('shows empty state message initially', () => {
    renderHome();

    expect(
      screen.getByText('Waiting for log events...')
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // SSE integration
  // ---------------------------------------------------------------------------

  it('displays lines received from SSE init event', () => {
    renderHome();

    act(() => {
      latestES().simulateOpen();
      latestES().simulateEvent('init', {
        lines: [
          {
            id: 'a',
            raw: 'First line',
            isStructured: false,
            lineNumber: 1,
          },
          {
            id: 'b',
            raw: 'Second line',
            isStructured: false,
            lineNumber: 2,
          },
        ],
      });
    });

    expect(screen.getByText('First line')).toBeInTheDocument();
    expect(screen.getByText('Second line')).toBeInTheDocument();
  });

  it('displays connection status from SSE', () => {
    renderHome();

    // Initially disconnected
    expect(screen.getByText('Disconnected')).toBeInTheDocument();

    act(() => {
      latestES().simulateOpen();
    });

    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Pause/resume toggle
  // ---------------------------------------------------------------------------

  it('toggles pause/resume and shows buffered count', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHome();

    // Send initial data
    act(() => {
      latestES().simulateOpen();
      latestES().simulateEvent('init', {
        lines: [
          { id: 'a', raw: 'Line A', isStructured: false, lineNumber: 1 },
        ],
      });
    });

    // Click Pause
    await user.click(screen.getByText('Pause'));

    expect(screen.getByText('Resume')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();

    // Click Resume
    await user.click(screen.getByText('Resume'));

    expect(screen.getByText('Pause')).toBeInTheDocument();
    expect(screen.getByText('Streaming')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Search propagation
  // ---------------------------------------------------------------------------

  it('search term filters visible log lines', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHome();

    // Send lines
    act(() => {
      latestES().simulateOpen();
      latestES().simulateEvent('init', {
        lines: [
          { id: 'a', raw: 'Error happened', isStructured: false, lineNumber: 1 },
          { id: 'b', raw: 'Info message', isStructured: false, lineNumber: 2 },
        ],
      });
    });

    // Type in search
    const input = screen.getByPlaceholderText('Search logs...');
    await user.type(input, 'Error');

    // Wait for debounce
    act(() => {
      vi.advanceTimersByTime(200);
    });

    // Only the matching line should be visible (search highlight splits text with <mark>)
    const logLines = document.querySelectorAll('.log-line-enter');
    const texts = Array.from(logLines).map((el) => el.textContent);
    expect(texts.some((t) => t?.includes('Error happened'))).toBe(true);
    expect(texts.some((t) => t?.includes('Info message'))).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Follow mode toggle
  // ---------------------------------------------------------------------------

  it('follow mode toggle is interactive', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHome();

    const followButton = screen.getByText('Follow');
    expect(followButton).toBeInTheDocument();

    // Click Follow button (toggles off then on)
    await user.click(followButton);
    // Button is still rendered (just style changes)
    expect(screen.getByText('Follow')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // StatusBar line count updates
  // ---------------------------------------------------------------------------

  it('updates line count as lines arrive', () => {
    renderHome();

    expect(screen.getByText('0 lines')).toBeInTheDocument();

    act(() => {
      latestES().simulateOpen();
      latestES().simulateEvent('init', {
        lines: [
          { id: 'a', raw: 'Line 1', isStructured: false, lineNumber: 1 },
          { id: 'b', raw: 'Line 2', isStructured: false, lineNumber: 2 },
          { id: 'c', raw: 'Line 3', isStructured: false, lineNumber: 3 },
        ],
      });
    });

    expect(screen.getByText('3 lines')).toBeInTheDocument();
  });
});
