import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import StatusBar from '@/components/StatusBar';

describe('StatusBar', () => {
  it('shows the line count', () => {
    render(<StatusBar lineCount={150} isPaused={false} />);

    expect(screen.getByText('150 lines')).toBeInTheDocument();
  });

  it('formats large line counts with locale string', () => {
    render(<StatusBar lineCount={1000} isPaused={false} />);

    // 1000.toLocaleString() produces "1,000" in en-US
    expect(screen.getByText('1,000 lines')).toBeInTheDocument();
  });

  it('shows zero lines', () => {
    render(<StatusBar lineCount={0} isPaused={false} />);

    expect(screen.getByText('0 lines')).toBeInTheDocument();
  });

  it('shows "Streaming" when not paused', () => {
    render(<StatusBar lineCount={10} isPaused={false} />);

    expect(screen.getByText('Streaming')).toBeInTheDocument();
    expect(screen.queryByText('Paused')).not.toBeInTheDocument();
  });

  it('shows "Paused" when paused', () => {
    render(<StatusBar lineCount={10} isPaused={true} />);

    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.queryByText('Streaming')).not.toBeInTheDocument();
  });

  it('shows green indicator dot when streaming', () => {
    const { container } = render(
      <StatusBar lineCount={10} isPaused={false} />
    );

    expect(container.querySelector('.bg-green-500')).toBeInTheDocument();
    expect(container.querySelector('.bg-amber-500')).not.toBeInTheDocument();
  });

  it('shows amber indicator dot when paused', () => {
    const { container } = render(
      <StatusBar lineCount={10} isPaused={true} />
    );

    expect(container.querySelector('.bg-amber-500')).toBeInTheDocument();
    expect(container.querySelector('.bg-green-500')).not.toBeInTheDocument();
  });

  it('shows "Last updated" text', () => {
    render(<StatusBar lineCount={5} isPaused={false} />);

    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
  });

  it('shows "--" for last updated when lineCount is 0', () => {
    render(<StatusBar lineCount={0} isPaused={false} />);

    expect(screen.getByText('Last updated: --')).toBeInTheDocument();
  });
});
