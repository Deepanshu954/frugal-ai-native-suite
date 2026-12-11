import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/lib/api';
import { renderWithProviders } from '@/test/testUtils';
import { CanvasTerminalPage } from './CanvasTerminalPage';

interface DrawCall {
  fillStyle: string;
  rect: [number, number, number, number];
}

describe('CanvasTerminalPage', () => {
  let drawCalls: DrawCall[] = [];
  let originalWebSocket: typeof WebSocket;

  beforeEach(() => {
    vi.restoreAllMocks();
    drawCalls = [];

    // Mock 2D canvas context cleanly for JSDOM and inspect fill colors
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((contextId: string) => {
      if (contextId !== '2d') return null;
      let currentFill = '';
      const fakeCtx = {
        set fillStyle(val: string) {
          currentFill = val;
        },
        get fillStyle() {
          return currentFill;
        },
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
          drawCalls.push({ fillStyle: currentFill, rect: [x, y, w, h] });
        }),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        fillText: vi.fn(),
      };
      return fakeCtx as unknown as CanvasRenderingContext2D;
    });

    originalWebSocket = globalThis.WebSocket;
    class StubWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = StubWebSocket.OPEN;
      binaryType = 'arraybuffer';
      onopen: (() => void) | null = null;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      constructor() {
        queueMicrotask(() => {
          this.onopen?.();
        });
      }
      send = vi.fn();
      close = vi.fn();
    }
    vi.stubGlobal('WebSocket', StubWebSocket);

    vi.spyOn(api, 'fetchCanvasInteractions').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.stubGlobal('WebSocket', originalWebSocket);
  });

  it('renders canvas in LOADING (#64748b), transitions to ACTIVE (#10b981), and completes Hover -> Drag -> Click', async () => {
    const recordSpy = vi.spyOn(api, 'recordCanvasInteraction').mockResolvedValue({
      id: 'tx-123',
      sessionId: 's1',
      sequenceNum: 1,
      actionType: 'HOVER_DRAG_CLICK',
      dragDeltaX: 15,
      latencyMs: 10,
      boundaryStatus: 'PROTECTED',
      createdAt: new Date().toISOString(),
    });

    renderWithProviders(<CanvasTerminalPage />, { initialEntries: ['/canvas'] });

    expect(await screen.findByText('WS: OPEN')).toBeInTheDocument();
    const canvas = screen.getByTestId('telemetry-canvas');
    expect(canvas).toHaveAttribute('width', '640');
    expect(canvas).toHaveAttribute('height', '320');
    expect(screen.getByTestId('canvas-balance-display')).toHaveTextContent('12500.50');
    expect(
      drawCalls.some(
        (c) => c.fillStyle === '#64748b' && c.rect[0] === 200 && c.rect[1] === 140,
      ),
    ).toBe(true);

    // Inject ACTIVE frame via window hook
    act(() => {
      window.__FRUGAL_INJECT_FRAME__?.({
        seq: 2,
        phase: 'ACTIVE',
        balanceDisplay: '12500.50',
        targetX: 200,
        targetY: 140,
        targetWidth: 140,
        targetHeight: 80,
      });
    });

    expect(screen.getByTestId('canvas-phase-badge')).toHaveTextContent('PHASE: ACTIVE');
    expect(
      drawCalls.some(
        (c) => c.fillStyle === '#10b981' && c.rect[0] === 200 && c.rect[1] === 140,
      ),
    ).toBe(true);

    // Execute Hover -> Drag 15px X -> Click on target box (220, 170)
    fireEvent.pointerMove(canvas, { clientX: 220, clientY: 170 });
    expect(screen.getByTestId('interaction-stage-badge')).toHaveTextContent('HOVERED');

    fireEvent.pointerDown(canvas, { clientX: 220, clientY: 170 });
    fireEvent.pointerMove(canvas, { clientX: 235, clientY: 170 });
    expect(screen.getByTestId('interaction-stage-badge')).toHaveTextContent('DRAGGED');
    expect(screen.getByTestId('drag-delta-badge')).toHaveTextContent('15px');

    fireEvent.pointerUp(canvas, { clientX: 235, clientY: 170 });
    fireEvent.click(canvas, { clientX: 235, clientY: 170 });

    expect(screen.getByTestId('interaction-stage-badge')).toHaveTextContent('COMPLETED');
    await waitFor(() => {
      expect(recordSpy).toHaveBeenCalledTimes(1);
      expect(recordSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          actionType: 'HOVER_DRAG_CLICK',
          dragDeltaX: 15,
          boundaryStatus: 'PROTECTED',
        }),
      );
    });

    // Follow-up explicit click without new drag should keep COMPLETED and not duplicate POST
    fireEvent.pointerMove(canvas, { clientX: 235, clientY: 170 });
    fireEvent.pointerDown(canvas, { clientX: 235, clientY: 170 });
    fireEvent.pointerUp(canvas, { clientX: 235, clientY: 170 });
    fireEvent.click(canvas, { clientX: 235, clientY: 170 });
    expect(screen.getByTestId('interaction-stage-badge')).toHaveTextContent('COMPLETED');
    expect(recordSpy).toHaveBeenCalledTimes(1);
  });

  it('triggers CanvasErrorBoundary on 1e+7 scientific notation and recovers on Reset Stream', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(api, 'triggerCanvasCorruption').mockResolvedValue({
      seq: 3,
      phase: 'ACTIVE',
      balanceDisplay: '1e+7',
      targetX: 200,
      targetY: 140,
      targetWidth: 140,
      targetHeight: 80,
      targetColor: '#10b981',
      serverEpochMicros: 1000,
      corrupted: true,
    });

    const user = userEvent.setup();

    try {
      renderWithProviders(<CanvasTerminalPage />, { initialEntries: ['/canvas'] });

      await user.click(screen.getByRole('button', { name: /Simulate Corrupted Frame \(1e\+7\)/i }));

      const boundaryAlert = await screen.findByTestId('canvas-exception-boundary');
      expect(boundaryAlert).toBeInTheDocument();
      expect(screen.getByTestId('canvas-boundary-error-detail')).toHaveTextContent(/1e\+7/);

      await user.click(screen.getByRole('button', { name: /Reset Stream/i }));

      await waitFor(() => {
        expect(screen.queryByTestId('canvas-exception-boundary')).not.toBeInTheDocument();
      });
      expect(screen.getByTestId('canvas-balance-display')).toHaveTextContent('12500.50');
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('bypasses ErrorBoundary when ?boundary=unprotected is set', async () => {
    renderWithProviders(<CanvasTerminalPage />, {
      initialEntries: ['/canvas?boundary=unprotected'],
    });

    expect(await screen.findByText('WS: OPEN')).toBeInTheDocument();
    expect(screen.getByTestId('boundary-mode-badge')).toHaveTextContent('BOUNDARY: UNPROTECTED');

    act(() => {
      window.__FRUGAL_INJECT_FRAME__?.({
        seq: 4,
        phase: 'ACTIVE',
        balanceDisplay: '1e+7',
        corrupted: true,
      });
    });

    expect(screen.queryByTestId('canvas-exception-boundary')).not.toBeInTheDocument();
    expect(screen.getByTestId('canvas-balance-display')).toHaveTextContent('1e+7');
  });
});
