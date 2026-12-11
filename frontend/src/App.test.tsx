import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/lib/api';
import { App } from './App';

describe('App Shell & Navigation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
    vi.spyOn(api, 'fetchActuatorHealth').mockResolvedValue({ status: 'UP' });
    vi.spyOn(api, 'fetchReplayAudit').mockResolvedValue([]);
    vi.spyOn(api, 'fetchCanvasInteractions').mockResolvedValue([]);
  });

  it('renders accessible Layout landmarks and navigates across lazy routes', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('banner')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Frugal AI-Native Engineering Workbench/i,
      }),
    ).toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: 'Q2 Replay' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Cryptographic Replay Gateway Monitor/i,
      }),
    ).toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: 'Q3 Shadow DOM' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Closed Shadow DOM/i,
      }),
    ).toBeInTheDocument();
  });
});
