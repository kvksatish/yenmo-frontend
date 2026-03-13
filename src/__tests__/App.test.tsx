import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '@/App';

// ---------------------------------------------------------------------------
// Mock EventSource globally (needed because App -> Home -> useSSE)
// ---------------------------------------------------------------------------

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  listeners: Record<string, ((e: MessageEvent) => void)[]> = {};
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (e: MessageEvent) => void) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(listener);
  }

  removeEventListener() {}
  close() {}
}

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders without crashing', () => {
    render(<App />);
    // Yenmo logo should be present
    expect(document.querySelector('img[alt="Yenmo"]')).toBeInTheDocument();
  });

  it('renders Home page at root route', () => {
    render(<App />);

    // Home page renders the Toolbar with search input
    expect(
      screen.getByPlaceholderText('Search logs...')
    ).toBeInTheDocument();

    // Home page renders StatusBar
    expect(screen.getByText('0 lines')).toBeInTheDocument();
  });

  it('uses BrowserRouter for routing (renders without MemoryRouter wrapper)', () => {
    const { container } = render(<App />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('renders all major sections of the log viewer', () => {
    render(<App />);

    // Header (logo)
    expect(document.querySelector('img[alt="Yenmo"]')).toBeInTheDocument();

    // Toolbar
    expect(screen.getByText('Pause')).toBeInTheDocument();
    expect(screen.getByText('Follow')).toBeInTheDocument();

    // LogViewer empty state
    expect(
      screen.getByText('Waiting for log events...')
    ).toBeInTheDocument();

    // StatusBar
    expect(screen.getByText('Streaming')).toBeInTheDocument();
  });
});
