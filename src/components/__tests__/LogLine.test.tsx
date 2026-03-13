import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import LogLine from '@/components/LogLine';
import type { ParsedLogLine } from '@/hooks/useSSE';

function makeLine(overrides: Partial<ParsedLogLine> = {}): ParsedLogLine {
  return {
    id: 'test-line',
    raw: '2024-01-01 INFO app.main Hello world',
    isStructured: true,
    lineNumber: 42,
    timestamp: '2024-01-01 12:00:00',
    level: 'INFO',
    module: 'app',
    function: 'main',
    message: 'Hello world',
    ...overrides,
  };
}

describe('LogLine', () => {
  // ---------------------------------------------------------------------------
  // Structured line rendering
  // ---------------------------------------------------------------------------

  it('renders line number', () => {
    render(<LogLine line={makeLine()} searchTerm="" />);

    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders timestamp', () => {
    render(<LogLine line={makeLine()} searchTerm="" />);

    expect(
      screen.getByText('2024-01-01 12:00:00')
    ).toBeInTheDocument();
  });

  it('renders level badge', () => {
    render(<LogLine line={makeLine({ level: 'ERROR' })} searchTerm="" />);

    expect(screen.getByText('ERROR')).toBeInTheDocument();
  });

  it('renders module.function', () => {
    render(<LogLine line={makeLine()} searchTerm="" />);

    expect(screen.getByText('app.main')).toBeInTheDocument();
  });

  it('renders message', () => {
    render(<LogLine line={makeLine()} searchTerm="" />);

    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Level badge colors
  // ---------------------------------------------------------------------------

  it('renders INFO badge with green styling', () => {
    const { container } = render(
      <LogLine line={makeLine({ level: 'INFO' })} searchTerm="" />
    );

    const badge = container.querySelector('.text-green-600');
    expect(badge).toBeInTheDocument();
    expect(badge?.textContent).toBe('INFO');
  });

  it('renders WARN badge with amber styling', () => {
    const { container } = render(
      <LogLine line={makeLine({ level: 'WARN' })} searchTerm="" />
    );

    const badge = container.querySelector('.text-amber-600');
    expect(badge).toBeInTheDocument();
    expect(badge?.textContent).toBe('WARN');
  });

  it('renders WARNING badge with amber styling', () => {
    const { container } = render(
      <LogLine line={makeLine({ level: 'WARNING' })} searchTerm="" />
    );

    const badge = container.querySelector('.text-amber-600');
    expect(badge).toBeInTheDocument();
  });

  it('renders ERROR badge with red styling', () => {
    const { container } = render(
      <LogLine line={makeLine({ level: 'ERROR' })} searchTerm="" />
    );

    const badge = container.querySelector('.text-red-600');
    expect(badge).toBeInTheDocument();
    expect(badge?.textContent).toBe('ERROR');
  });

  it('renders DEBUG badge with blue styling', () => {
    const { container } = render(
      <LogLine line={makeLine({ level: 'DEBUG' })} searchTerm="" />
    );

    const badge = container.querySelector('.text-blue-600');
    expect(badge).toBeInTheDocument();
    expect(badge?.textContent).toBe('DEBUG');
  });

  it('renders unknown level with gray fallback styling', () => {
    const { container } = render(
      <LogLine line={makeLine({ level: 'TRACE' })} searchTerm="" />
    );

    const badge = container.querySelector('.text-muted-foreground');
    expect(badge).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Unstructured line
  // ---------------------------------------------------------------------------

  it('renders unstructured line with raw text', () => {
    const line = makeLine({
      isStructured: false,
      raw: 'Just a plain line of text',
      timestamp: undefined,
      level: undefined,
      module: undefined,
      function: undefined,
      message: undefined,
    });

    render(<LogLine line={line} searchTerm="" />);

    expect(
      screen.getByText('Just a plain line of text')
    ).toBeInTheDocument();
  });

  it('renders line number for unstructured line', () => {
    const line = makeLine({
      isStructured: false,
      lineNumber: 7,
    });

    render(<LogLine line={line} searchTerm="" />);

    expect(screen.getByText('7')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Search highlighting (RISK)
  // ---------------------------------------------------------------------------

  it('wraps matching text in <mark> tags', () => {
    const { container } = render(
      <LogLine line={makeLine({ message: 'Error occurred here' })} searchTerm="Error" />
    );

    const marks = container.querySelectorAll('mark');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('Error');
  });

  it('highlights search term case-insensitively', () => {
    const { container } = render(
      <LogLine
        line={makeLine({ message: 'ERROR in module error handler' })}
        searchTerm="error"
      />
    );

    const marks = container.querySelectorAll('mark');
    // Should match both "ERROR" and "error"
    expect(marks.length).toBeGreaterThanOrEqual(2);
  });

  it('highlights search term in all fields (timestamp, module.function, message)', () => {
    const line = makeLine({
      timestamp: 'test-timestamp',
      module: 'test',
      function: 'handler',
      message: 'test message',
    });

    const { container } = render(
      <LogLine line={line} searchTerm="test" />
    );

    const marks = container.querySelectorAll('mark');
    // "test" appears in timestamp, module (test.handler), and message
    expect(marks.length).toBeGreaterThanOrEqual(3);
  });

  it('does not add <mark> tags when searchTerm is empty', () => {
    const { container } = render(
      <LogLine line={makeLine()} searchTerm="" />
    );

    expect(container.querySelectorAll('mark')).toHaveLength(0);
  });

  it('highlights in unstructured lines too', () => {
    const line = makeLine({
      isStructured: false,
      raw: 'Connection error at line 42',
    });

    const { container } = render(
      <LogLine line={line} searchTerm="error" />
    );

    const marks = container.querySelectorAll('mark');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('error');
  });

  // ---------------------------------------------------------------------------
  // Fade-in animation class
  // ---------------------------------------------------------------------------

  it('has fade-in animation class (log-line-enter)', () => {
    const { container } = render(
      <LogLine line={makeLine()} searchTerm="" />
    );

    expect(
      container.querySelector('.log-line-enter')
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Fixed-width grid column alignment
  // ---------------------------------------------------------------------------

  it('renders all fixed-width column containers for structured line', () => {
    const { container } = render(
      <LogLine line={makeLine()} searchTerm="" />
    );

    // Line number column: w-10
    expect(container.querySelector('.w-10')).toBeInTheDocument();
    // Timestamp column: w-[120px]
    expect(container.querySelector('.w-\\[120px\\]')).toBeInTheDocument();
    // Level column: w-[60px]
    expect(container.querySelector('.w-\\[60px\\]')).toBeInTheDocument();
    // Module column: w-[220px]
    expect(container.querySelector('.w-\\[220px\\]')).toBeInTheDocument();
  });

  it('renders fixed-width column containers even when fields are empty', () => {
    const line = makeLine({
      timestamp: undefined,
      level: undefined,
      module: undefined,
      function: undefined,
      message: undefined,
    });

    const { container } = render(
      <LogLine line={line} searchTerm="" />
    );

    // All column wrappers should still be present
    expect(container.querySelector('.w-10')).toBeInTheDocument();
    expect(container.querySelector('.w-\\[120px\\]')).toBeInTheDocument();
    expect(container.querySelector('.w-\\[60px\\]')).toBeInTheDocument();
    expect(container.querySelector('.w-\\[220px\\]')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Dark mode search highlight classes
  // ---------------------------------------------------------------------------

  it('search highlight mark has dark mode classes', () => {
    const { container } = render(
      <LogLine line={makeLine({ message: 'Error occurred here' })} searchTerm="Error" />
    );

    const mark = container.querySelector('mark');
    expect(mark).toBeInTheDocument();
    expect(mark?.className).toContain('dark:bg-yellow-500/30');
    expect(mark?.className).toContain('dark:text-yellow-200');
  });
});
