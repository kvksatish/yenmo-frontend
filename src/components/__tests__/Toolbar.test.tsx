import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Toolbar from '@/components/Toolbar';

const defaultProps = {
  isPaused: false,
  onTogglePause: vi.fn(),
  followMode: true,
  onToggleFollow: vi.fn(),
  onSearchChange: vi.fn(),
  bufferedCount: 0,
};

describe('Toolbar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders search input with placeholder "Search logs..."', () => {
    render(<Toolbar {...defaultProps} />);

    expect(
      screen.getByPlaceholderText('Search logs...')
    ).toBeInTheDocument();
  });

  it('shows "Pause" button when not paused', () => {
    render(<Toolbar {...defaultProps} isPaused={false} />);

    expect(screen.getByText('Pause')).toBeInTheDocument();
    expect(screen.queryByText('Resume')).not.toBeInTheDocument();
  });

  it('shows "Resume" button when paused', () => {
    render(<Toolbar {...defaultProps} isPaused={true} />);

    expect(screen.getByText('Resume')).toBeInTheDocument();
    expect(screen.queryByText('Pause')).not.toBeInTheDocument();
  });

  it('calls onTogglePause when pause/resume button is clicked', async () => {
    const onTogglePause = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Toolbar {...defaultProps} onTogglePause={onTogglePause} />
    );

    await user.click(screen.getByText('Pause'));

    expect(onTogglePause).toHaveBeenCalledOnce();
  });

  it('shows buffered count badge when paused and bufferedCount > 0', () => {
    render(
      <Toolbar {...defaultProps} isPaused={true} bufferedCount={42} />
    );

    expect(screen.getByText('+42')).toBeInTheDocument();
  });

  it('does not show buffered count badge when bufferedCount is 0', () => {
    render(
      <Toolbar {...defaultProps} isPaused={true} bufferedCount={0} />
    );

    expect(screen.queryByText('+0')).not.toBeInTheDocument();
  });

  it('does not show buffered count badge when not paused', () => {
    render(
      <Toolbar {...defaultProps} isPaused={false} bufferedCount={10} />
    );

    expect(screen.queryByText('+10')).not.toBeInTheDocument();
  });

  it('renders Follow button', () => {
    render(<Toolbar {...defaultProps} />);

    expect(screen.getByText('Follow')).toBeInTheDocument();
  });

  it('calls onToggleFollow when Follow button is clicked', async () => {
    const onToggleFollow = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Toolbar {...defaultProps} onToggleFollow={onToggleFollow} />
    );

    await user.click(screen.getByText('Follow'));

    expect(onToggleFollow).toHaveBeenCalledOnce();
  });

  it('calls onSearchChange with debounced value after 150ms', async () => {
    const onSearchChange = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Toolbar {...defaultProps} onSearchChange={onSearchChange} />
    );

    const input = screen.getByPlaceholderText('Search logs...');
    await user.type(input, 'error');

    // The debounce fires after 150ms from the last keystroke
    vi.advanceTimersByTime(150);

    // Should eventually be called with the final value
    expect(onSearchChange).toHaveBeenCalledWith('error');
  });

  it('debounces search input — intermediate values do not trigger callback immediately', async () => {
    const onSearchChange = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Toolbar {...defaultProps} onSearchChange={onSearchChange} />
    );

    const input = screen.getByPlaceholderText('Search logs...');

    // Type one character
    await user.type(input, 'e');

    // Before 150ms, onSearchChange should not have been called with 'e'
    // (it may be called with '' from initial render effect)
    const callsBeforeDebounce = onSearchChange.mock.calls.filter(
      (c: string[]) => c[0] === 'e'
    );
    expect(callsBeforeDebounce).toHaveLength(0);

    // After 150ms it should fire
    vi.advanceTimersByTime(150);
    expect(onSearchChange).toHaveBeenCalledWith('e');
  });
});
