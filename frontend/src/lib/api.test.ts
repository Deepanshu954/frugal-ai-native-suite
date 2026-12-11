import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  extractApiErrorMessage,
  fetchActuatorHealth,
  fetchCanvasInteractions,
  fetchCanvasState,
  fetchReplayAudit,
  initiateTransactionChallenge,
  parseProblemDetail,
  recordCanvasInteraction,
  submitSignedTransactionUpdate,
  triggerCanvasCorruption,
} from './api';

describe('api client and RFC 7807 error helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('parses ProblemDetail from Axios errors and returns null for non-Axios values', () => {
    expect(parseProblemDetail(new Error('plain'))).toBeNull();
    expect(parseProblemDetail('string-err')).toBeNull();

    const headers = new AxiosHeaders();
    const axiosErr = new AxiosError(
      'Conflict',
      'ERR_BAD_REQUEST',
      { headers },
      undefined,
      {
        status: 409,
        statusText: 'Conflict',
        headers,
        config: { headers },
        data: {
          status: 409,
          title: 'Conflict',
          detail: 'Replay attack detected',
          errorCode: 'REPLAY_ATTACK_DETECTED',
          traceId: 'trace-409',
        },
      },
    );

    const parsed = parseProblemDetail(axiosErr);
    expect(parsed?.errorCode).toBe('REPLAY_ATTACK_DETECTED');
    expect(extractApiErrorMessage(axiosErr)).toBe('Replay attack detected (traceId: trace-409)');
  });

  it('handles ProblemDetail without traceId, title-only, timeout, unreachable, HTTP fallback, and unknown errors', () => {
    const headers = new AxiosHeaders();
    const detailOnly = new AxiosError(
      'Bad Request',
      'ERR_BAD_REQUEST',
      { headers },
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers,
        config: { headers },
        data: { detail: 'Validation failed' },
      },
    );
    expect(extractApiErrorMessage(detailOnly)).toBe('Validation failed');

    const titleOnly = new AxiosError(
      'Forbidden',
      'ERR_BAD_REQUEST',
      { headers },
      undefined,
      {
        status: 403,
        statusText: 'Forbidden',
        headers,
        config: { headers },
        data: { title: 'Access Denied' },
      },
    );
    expect(extractApiErrorMessage(titleOnly)).toBe('Access Denied');

    const timeoutErr = new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED', { headers });
    expect(extractApiErrorMessage(timeoutErr)).toContain('timed out');

    const networkErr = new AxiosError('Network Error', 'ERR_NETWORK', { headers });
    expect(extractApiErrorMessage(networkErr)).toContain('Backend service unreachable');

    const rawHttpErr = new AxiosError(
      'Server Error',
      'ERR_BAD_RESPONSE',
      { headers },
      undefined,
      {
        status: 502,
        statusText: 'Bad Gateway',
        headers,
        config: { headers },
        data: 'plain-text-error',
      },
    );
    expect(extractApiErrorMessage(rawHttpErr)).toBe('HTTP 502: Server Error');
    expect(extractApiErrorMessage(new Error('Boom'))).toBe('Boom');
    expect(extractApiErrorMessage(12345)).toBe('An unexpected error occurred.');
  });

  it('calls backend REST endpoints with expected routes, payloads, and signed headers', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { status: 'UP' } });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { ok: true } });
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { status: 'COMMITTED' } });

    await fetchActuatorHealth();
    expect(getSpy).toHaveBeenCalledWith('/actuator/health');

    await fetchCanvasState();
    expect(getSpy).toHaveBeenCalledWith('/api/v1/canvas/state');

    await triggerCanvasCorruption('9.9e8');
    expect(postSpy).toHaveBeenCalledWith('/api/v1/canvas/corrupt', null, {
      params: { balanceDisplay: '9.9e8' },
    });

    await triggerCanvasCorruption();
    expect(postSpy).toHaveBeenCalledWith('/api/v1/canvas/corrupt', null, {
      params: { balanceDisplay: '1e+7' },
    });

    const interactionReq = {
      sessionId: 'sess-1',
      sequenceNum: 2,
      actionType: 'HOVER_DRAG_CLICK',
      dragDeltaX: 15,
      latencyMs: 42,
      boundaryStatus: 'PROTECTED',
    };
    await recordCanvasInteraction(interactionReq);
    expect(postSpy).toHaveBeenCalledWith('/api/v1/canvas/interactions', interactionReq);

    await fetchCanvasInteractions();
    expect(getSpy).toHaveBeenCalledWith('/api/v1/canvas/interactions');

    await fetchReplayAudit();
    expect(getSpy).toHaveBeenCalledWith('/api/v1/transactions/audit');

    const createReq = { amount: 100, currency: 'USD', description: 'Test' };
    await initiateTransactionChallenge(createReq);
    expect(postSpy).toHaveBeenCalledWith('/api/v1/transactions', createReq);

    const signedHeaders = {
      'X-Frugal-Mac': 'mac123',
      'X-Frugal-Timestamp': '1733900000000000',
      'X-Challenge-Nonce': 'nonce123',
    };
    await submitSignedTransactionUpdate('tx-1', '{"amount":100}', signedHeaders, false);
    expect(putSpy).toHaveBeenCalledWith('/api/v1/transactions/tx-1', '{"amount":100}', {
      headers: { 'Content-Type': 'application/json', ...signedHeaders },
    });

    await submitSignedTransactionUpdate('tx-1', '{"amount":100}', signedHeaders, true);
    expect(putSpy).toHaveBeenCalledWith('/api/v1/vulnerable-transactions/tx-1', '{"amount":100}', {
      headers: { 'Content-Type': 'application/json', ...signedHeaders },
    });
  });
});
