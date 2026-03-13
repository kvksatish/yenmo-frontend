import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Header from '@/components/Header';
import { ThemeProvider } from '@/hooks/useTheme';

function renderHeader(isConnected: boolean) {
  return render(
    <ThemeProvider>
      <Header isConnected={isConnected} />
    </ThemeProvider>
  );
}

describe('Header', () => {
  it('renders the Yenmo logo', () => {
    renderHeader(true);
    const logo = document.querySelector('img[alt="Yenmo"]');
    expect(logo).toBeInTheDocument();
  });

  it('shows "Live" text when isConnected is true', () => {
    renderHeader(true);
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.queryByText('Disconnected')).not.toBeInTheDocument();
  });

  it('shows green status indicator when connected', () => {
    const { container } = renderHeader(true);
    const dot = container.querySelector('.bg-green-500');
    expect(dot).toBeInTheDocument();
  });

  it('shows "Disconnected" text when isConnected is false', () => {
    renderHeader(false);
    expect(screen.getByText('Disconnected')).toBeInTheDocument();
    expect(screen.queryByText('Live')).not.toBeInTheDocument();
  });

  it('shows red status indicator when disconnected', () => {
    const { container } = renderHeader(false);
    const dot = container.querySelector('.bg-red-500');
    expect(dot).toBeInTheDocument();
  });

  it('shows ping animation only when connected', () => {
    const { container: connectedContainer } = renderHeader(true);
    expect(connectedContainer.querySelector('.animate-ping')).toBeInTheDocument();

    const { container: disconnectedContainer } = renderHeader(false);
    expect(disconnectedContainer.querySelector('.animate-ping')).not.toBeInTheDocument();
  });

  it('renders as a header element', () => {
    renderHeader(true);
    expect(document.querySelector('header')).toBeInTheDocument();
  });
});
