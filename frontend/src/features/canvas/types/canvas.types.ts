import type { CanvasFrameMessage } from '@/lib/api';

export type InteractionStage = 'IDLE' | 'HOVERED' | 'DRAGGED' | 'COMPLETED';

export type WsConnectionState = 'CONNECTING' | 'OPEN' | 'CLOSED' | 'ERROR';

export interface InteractionTelemetry {
  stage: InteractionStage;
  dragDeltaX: number;
  latencyMs: number;
  lastSavedId: string | null;
  lastError: string | null;
}

export const STRICT_BALANCE_REGEX = /^\d+(\.\d{1,2})?$/;

export const INITIAL_SAFE_FRAME: CanvasFrameMessage = {
  seq: 0,
  phase: 'LOADING',
  balanceDisplay: '12500.50',
  targetX: 200,
  targetY: 140,
  targetWidth: 140,
  targetHeight: 80,
  targetColor: '#64748b',
  serverEpochMicros: 0,
  corrupted: false,
};

export class CanvasInvariantError extends Error {
  public readonly rawBalance: string;
  public readonly seq: number;

  constructor(rawBalance: string, seq: number, message: string) {
    super(message);
    this.name = 'CanvasInvariantError';
    this.rawBalance = rawBalance;
    this.seq = seq;
  }
}

/**
 * Validates incoming balanceDisplay strictly against /^\d+(\.\d{1,2})?$/
 * unless unprotected boundary bypass mode is explicitly enabled.
 */
export function validateCanvasBalance(
  frame: CanvasFrameMessage,
  unprotected: boolean,
): void {
  if (unprotected) {
    return;
  }
  if (!STRICT_BALANCE_REGEX.test(frame.balanceDisplay)) {
    throw new CanvasInvariantError(
      frame.balanceDisplay,
      frame.seq,
      `Numeric invariant violation on seq #${frame.seq}: balanceDisplay "${frame.balanceDisplay}" rejected by strict currency pattern /^\\d+(\\.\\d{1,2})?$/`,
    );
  }
}

declare global {
  interface Window {
    __FRUGAL_INJECT_FRAME__?: (frame: Partial<CanvasFrameMessage>) => void;
  }
}
