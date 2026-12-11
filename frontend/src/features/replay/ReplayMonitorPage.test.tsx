import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/lib/api';
import { renderWithProviders } from '@/test/testUtils';
import { ReplayMonitorPage } from './ReplayMonitorPage';

const MOCK_EVENTS: api.ReplayAuditEventResponse[] = [
  {
    id: 'evt-1',
    transactionId: 'tx-1111',
    eventType: 'CHALLENGE_ISSUED',
    maskedHmac: 'none',
    httpStatus: 201,
    detail: 'Nonce & salt generated',
    createdAt: '2026-12-11T09:00:00Z',
  },
  {
    id: 'evt-2',
    transactionId: 'tx-1111',
    eventType: 'SECURE_UPDATE_COMMITTED',
    maskedHmac: 'a8f10b***9c3e',
    httpStatus: 200,
    detail: 'Authenticated mutation committed; nonce burned',
    createdAt: '2026-12-11T09:00:01Z',
  },
  {
    id: 'evt-3',
    transactionId: 'tx-1111',
    eventType: 'REPLAY_REJECTED',
    maskedHmac: 'a8f10b***9c3e',
    httpStatus: 409,
    detail: 'Duplicate replay payload or consumed nonce rejected',
    createdAt: '2026-12-11T09:00:02Z',
  },
  {
    id: 'evt-4',
    transactionId: 'tx-2222',
    eventType: 'VULNERABLE_REPLAY_ACCEPTED',
    maskedHmac: 'deadbe***1234',
    httpStatus: 200,
    detail: 'Simulated vulnerable node accepted unguarded mutation',
    createdAt: '2026-12-11T09:00:03Z',
  },
];

describe('ReplayMonitorPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders audit table with 201, 200, 409, and vulnerable node events and supports filtering', async () => {
    vi.spyOn(api, 'fetchReplayAudit').mockResolvedValue(MOCK_EVENTS);
    const user = userEvent.setup();

    renderWithProviders(<ReplayMonitorPage />);

    const table = await screen.findByTestId('replay-audit-table');
    expect(table).toHaveTextContent('CHALLENGE_ISSUED');
    expect(table).toHaveTextContent('SECURE_UPDATE_COMMITTED');
    expect(table).toHaveTextContent('REPLAY_REJECTED');
    expect(table).toHaveTextContent('409');
    expect(table).toHaveTextContent('VULNERABLE_REPLAY_ACCEPTED');

    await user.click(screen.getByRole('button', { name: 'REPLAY_REJECTED' }));
    expect(table).toHaveTextContent('REPLAY_REJECTED');
    expect(table).not.toHaveTextContent('CHALLENGE_ISSUED');
  });

  it('initiates a POST challenge and renders the returned nonce and salt', async () => {
    vi.spyOn(api, 'fetchReplayAudit').mockResolvedValue([]);
    const postSpy = vi.spyOn(api, 'initiateTransactionChallenge').mockResolvedValue({
      id: '99999999-1111-2222-3333-444444444444',
      externalTxRef: 'TX-AB12CD34',
      status: 'CHALLENGE_ISSUED',
      challengeNonce: 'abcdef0123456789abcdef0123456789',
      serverTimestampMicros: 1733900000123456,
      salt: 'f00dbabe',
      amount: 500.25,
      currency: 'EUR',
    });

    const user = userEvent.setup();
    renderWithProviders(<ReplayMonitorPage />);

    const amountInput = screen.getByLabelText(/Amount/i);
    const currencyInput = screen.getByLabelText(/Currency/i);
    const descInput = screen.getByLabelText(/Description/i);

    await user.clear(amountInput);
    await user.type(amountInput, '500.25');
    await user.clear(currencyInput);
    await user.type(currencyInput, 'EUR');
    await user.clear(descInput);
    await user.type(descInput, 'Cross-border settlement');

    await user.click(screen.getByRole('button', { name: /Initiate POST Challenge/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith({
        amount: 500.25,
        currency: 'EUR',
        description: 'Cross-border settlement',
      });
    });

    const challengeCard = await screen.findByTestId('latest-challenge-card');
    expect(challengeCard).toHaveTextContent('TX-AB12CD34');
    expect(challengeCard).toHaveTextContent('abcdef0123456789abcdef0123456789');
    expect(challengeCard).toHaveTextContent('f00dbabe');
  });
});
