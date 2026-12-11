import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import * as api from '@/lib/api';
import { renderWithProviders } from '@/test/testUtils';
import { DashboardPage } from './DashboardPage';

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders live actuator UP status and navigation cards for Q1, Q2, and Q3', async () => {
    vi.spyOn(api, 'fetchActuatorHealth').mockResolvedValue({
      status: 'UP',
      components: {
        db: { status: 'UP' },
        diskSpace: { status: 'UP' },
      },
    });

    renderWithProviders(<DashboardPage />);

    expect(
      screen.getByRole('heading', { name: /Frugal AI-Native Engineering Workbench/i }),
    ).toBeInTheDocument();

    expect(await screen.findByText(/STATUS: UP/i)).toBeInTheDocument();
    expect(screen.getByText('db')).toBeInTheDocument();

    const canvasLink = screen.getByRole('link', { name: /Open Q1 Canvas Terminal/i });
    const replayLink = screen.getByRole('link', { name: /Open Q2 Replay Monitor/i });
    const shadowLink = screen.getByRole('link', { name: /Open Q3 Shadow Playground/i });

    expect(canvasLink).toHaveAttribute('href', '/canvas');
    expect(replayLink).toHaveAttribute('href', '/replay');
    expect(shadowLink).toHaveAttribute('href', '/shadow');
  });

  it('displays offline alert badge when backend actuator health check fails', async () => {
    vi.spyOn(api, 'fetchActuatorHealth').mockRejectedValue(
      new Error('Backend service unreachable'),
    );

    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('actuator-status-badge')).toHaveTextContent(
        /OFFLINE \/ UNREACHABLE/i,
      );
    });
  });
});
