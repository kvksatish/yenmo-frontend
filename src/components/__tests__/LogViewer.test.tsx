import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import LogViewer from '@/components/LogViewer';
import type { ParsedLogLine } from '@/hooks/useSSE';

function makeLine(overrides: Partial<ParsedLogLine> = {}): ParsedLogLine {
  return {
    id: `line-${Math.random().toString(36).slice(2)}`,
    raw: 'raw log text',
    isStructured: false,
    lineNumber: 1,
    ...overrides,
  };
}

describe('LogViewer', () => {
  // ---------------------------------------------------------------------------
  // Rendering lines
  // ---------------------------------------------------------------------------

  it('renders a list of log lines', () => {
    const lines = [
      makeLine({ id: 'a', raw: 'Line A', lineNumber: 1 }),
      makeLine({ id: 'b', raw: 'Line B', lineNumber: 2 }),
      makeLine({ id: 'c', raw: 'Line C', lineNumber: 3 }),
    ];

    render(
      <LogViewer lines={lines} searchTerm="" followMode={false} />
    );

    expect(screen.getByText('Line A')).toBeInTheDocument();
    expect(screen.getByText('Line B')).toBeInTheDocument();
    expect(screen.getByText('Line C')).toBeInTheDocument();
  });

  it('displays lines in the order provided (newest first)', () => {
    const lines = [
      makeLine({ id: 'newest', raw: 'Newest log', lineNumber: 3 }),
      makeLine({ id: 'middle', raw: 'Middle log', lineNumber: 2 }),
      makeLine({ id: 'oldest', raw: 'Oldest log', lineNumber: 1 }),
    ];

    const { container } = render(
      <LogViewer lines={lines} searchTerm="" followMode={false} />
    );

    const logLineElements = container.querySelectorAll('.log-line-enter');
    expect(logLineElements).toHaveLength(3);

    // First rendered element should contain the newest log
    expect(logLineElements[0].textContent).toContain('Newest log');
    expect(logLineElements[2].textContent).toContain('Oldest log');
  });

  // ---------------------------------------------------------------------------
  // Empty state
  // ---------------------------------------------------------------------------

  it('shows "Waiting for log events..." when no lines exist', () => {
    render(
      <LogViewer lines={[]} searchTerm="" followMode={false} />
    );

    expect(
      screen.getByText('Waiting for log events...')
    ).toBeInTheDocument();
  });

  it('shows "No lines match your search." when lines exist but none match search', () => {
    const lines = [
      makeLine({ id: 'a', raw: 'Some log line' }),
    ];

    render(
      <LogViewer lines={lines} searchTerm="zzzznotfound" followMode={false} />
    );

    expect(
      screen.getByText('No lines match your search.')
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Search filtering
  // ---------------------------------------------------------------------------

  it('filters lines by search term', () => {
    const lines = [
      makeLine({ id: 'a', raw: 'Error occurred in module' }),
      makeLine({ id: 'b', raw: 'Info: all systems normal' }),
      makeLine({ id: 'c', raw: 'Another error here' }),
    ];

    const { container } = render(
      <LogViewer lines={lines} searchTerm="error" followMode={false} />
    );

    // Search highlighting splits text across <mark> elements, so use textContent
    const logLines = container.querySelectorAll('.log-line-enter');
    const texts = Array.from(logLines).map((el) => el.textContent);
    expect(texts.some((t) => t?.includes('Error occurred in module'))).toBe(true);
    expect(texts.some((t) => t?.includes('Another error here'))).toBe(true);
    expect(texts.some((t) => t?.includes('Info: all systems normal'))).toBe(false);
  });

  it('search filtering is case-insensitive', () => {
    const lines = [
      makeLine({ id: 'a', raw: 'ERROR in module' }),
      makeLine({ id: 'b', raw: 'debug message' }),
    ];

    const { container } = render(
      <LogViewer lines={lines} searchTerm="error" followMode={false} />
    );

    // ERROR (uppercase) should still match "error" search (case-insensitive)
    const logLines = container.querySelectorAll('.log-line-enter');
    const texts = Array.from(logLines).map((el) => el.textContent);
    expect(texts.some((t) => t?.includes('ERROR in module'))).toBe(true);
    expect(texts.some((t) => t?.includes('debug message'))).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Scroll handling
  // ---------------------------------------------------------------------------

  it('has a scrollable container with overflow-y-auto', () => {
    const { container } = render(
      <LogViewer lines={[]} searchTerm="" followMode={false} />
    );

    const scrollContainer = container.querySelector('.overflow-y-auto');
    expect(scrollContainer).toBeInTheDocument();
  });

  it('uses a ref-based container for scroll management', () => {
    const lines = [makeLine({ id: 'a', raw: 'test' })];
    const { container } = render(
      <LogViewer lines={lines} searchTerm="" followMode={true} />
    );

    // The container should exist and be set up for programmatic scroll control
    const scrollContainer = container.firstElementChild;
    expect(scrollContainer).toBeInTheDocument();
    expect(scrollContainer?.className).toContain('overflow-y-auto');
  });

  // ---------------------------------------------------------------------------
  // searchTerm propagation
  // ---------------------------------------------------------------------------

  it('passes search term to LogLine components for highlighting', () => {
    const lines = [
      makeLine({ id: 'a', raw: 'Error log entry' }),
    ];

    const { container } = render(
      <LogViewer lines={lines} searchTerm="Error" followMode={false} />
    );

    // LogLine should render <mark> for highlighted text
    const marks = container.querySelectorAll('mark');
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].textContent).toBe('Error');
  });
});
