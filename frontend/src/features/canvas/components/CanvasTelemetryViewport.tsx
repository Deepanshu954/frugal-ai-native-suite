import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import {
  validateCanvasBalance,
  type InteractionStage,
  type InteractionTelemetry,
  type WsConnectionState,
} from '@/features/canvas/types/canvas.types';
import type { CanvasFrameMessage, RecordCanvasInteractionRequest } from '@/lib/api';

export interface CanvasTelemetryViewportProps {
  frame: CanvasFrameMessage;
  wsState: WsConnectionState;
  unprotected: boolean;
  sessionId: string;
  onRecordInteraction: (payload: RecordCanvasInteractionRequest) => Promise<string | null>;
}

const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 320;
const MIN_DRAG_DELTA_PX = 12;

interface DragOrigin {
  x: number;
  y: number;
  startedAt: number;
  seq: number;
}

interface CompletedDrag {
  deltaX: number;
  startedAt: number;
  seq: number;
}

function stageBadgeVariant(stage: InteractionStage) {
  switch (stage) {
    case 'COMPLETED':
      return 'success' as const;
    case 'DRAGGED':
      return 'info' as const;
    case 'HOVERED':
      return 'warning' as const;
    default:
      return 'neutral' as const;
  }
}

export function CanvasTelemetryViewport({
  frame,
  wsState,
  unprotected,
  sessionId,
  onRecordInteraction,
}: CanvasTelemetryViewportProps) {
  // Throws synchronously into CanvasErrorBoundary when balanceDisplay is corrupted (e.g. 1e+7)
  validateCanvasBalance(frame, unprotected);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragOriginRef = useRef<DragOrigin | null>(null);
  const completedDragRef = useRef<CompletedDrag | null>(null);

  const [telemetry, setTelemetry] = useState<InteractionTelemetry>({
    stage: 'IDLE',
    dragDeltaX: 0,
    latencyMs: 0,
    lastSavedId: null,
    lastError: null,
  });

  const isActive = frame.phase === 'ACTIVE';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    // Clear canvas with high-contrast dark slate background (#0f172a)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle telemetry grid lines outside/behind target box
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let x = 40; x < CANVAS_WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
      ctx.stroke();
    }
    for (let y = 40; y < CANVAS_HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
      ctx.stroke();
    }

    // Draw solid target block so getImageData inside target box reads exact RGB:
    // LOADING => #64748b (100,116,139) | ACTIVE => #10b981 (16,185,129)
    const targetFill = frame.phase === 'ACTIVE' ? '#10b981' : '#64748b';
    ctx.fillStyle = targetFill;
    ctx.fillRect(frame.targetX, frame.targetY, frame.targetWidth, frame.targetHeight);

    // Draw diagnostic metadata strictly OUTSIDE the target rectangle so center pixels remain pure
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `SEQ #${frame.seq} | PHASE: ${frame.phase} | TARGET (${frame.targetX}, ${frame.targetY})`,
      16,
      24,
    );
    ctx.fillText(
      `BALANCE: $${frame.balanceDisplay}`,
      16,
      CANVAS_HEIGHT - 16,
    );
  }, [frame]);

  const toCanvasCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: clientX, y: clientY };
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? CANVAS_WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? CANVAS_HEIGHT / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }, []);

  const isInsideTarget = useCallback(
    (x: number, y: number) =>
      x >= frame.targetX &&
      x <= frame.targetX + frame.targetWidth &&
      y >= frame.targetY &&
      y <= frame.targetY + frame.targetHeight,
    [frame.targetHeight, frame.targetWidth, frame.targetX, frame.targetY],
  );

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLCanvasElement>) => {
      if (!isActive) {
        return;
      }
      const { x, y } = toCanvasCoords(event.clientX, event.clientY);

      if (dragOriginRef.current) {
        const deltaX = Math.round(x - dragOriginRef.current.x);
        if (Math.abs(deltaX) >= MIN_DRAG_DELTA_PX) {
          completedDragRef.current = {
            deltaX,
            startedAt: dragOriginRef.current.startedAt,
            seq: dragOriginRef.current.seq,
          };
          setTelemetry((prev) => ({
            ...prev,
            stage: 'DRAGGED',
            dragDeltaX: deltaX,
          }));
        }
        return;
      }

      if (isInsideTarget(x, y)) {
        setTelemetry((prev) =>
          prev.stage === 'IDLE' ? { ...prev, stage: 'HOVERED' } : prev,
        );
      }
    },
    [isActive, isInsideTarget, toCanvasCoords],
  );

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLCanvasElement>) => {
      if (!isActive) {
        return;
      }
      const { x, y } = toCanvasCoords(event.clientX, event.clientY);
      if (!isInsideTarget(x, y)) {
        return;
      }
      dragOriginRef.current = {
        x,
        y,
        startedAt: performance.now(),
        seq: frame.seq,
      };
      completedDragRef.current = null;
      setTelemetry((prev) => ({
        ...prev,
        stage: prev.stage === 'IDLE' ? 'HOVERED' : prev.stage,
        lastError: null,
      }));
    },
    [frame.seq, isActive, isInsideTarget, toCanvasCoords],
  );

  const handlePointerUp = useCallback(() => {
    dragOriginRef.current = null;
  }, []);

  const handleClick = useCallback(() => {
    if (!isActive || !completedDragRef.current) {
        return;
      }
      const drag = completedDragRef.current;
      completedDragRef.current = null;

      const latencyMs = Math.max(1, Math.round(performance.now() - drag.startedAt));
      setTelemetry((prev) => ({
        ...prev,
        stage: 'COMPLETED',
        dragDeltaX: drag.deltaX,
        latencyMs,
      }));

      void onRecordInteraction({
        sessionId,
        sequenceNum: drag.seq,
        actionType: 'HOVER_DRAG_CLICK',
        dragDeltaX: drag.deltaX,
        latencyMs,
        boundaryStatus: unprotected ? 'UNPROTECTED' : 'PROTECTED',
      }).then(
        (savedId) => {
          setTelemetry((prev) => ({
            ...prev,
            lastSavedId: savedId,
            lastError: null,
          }));
        },
        (err: unknown) => {
          const message = err instanceof Error ? err.message : 'Telemetry dispatch failed';
          setTelemetry((prev) => ({
            ...prev,
            lastError: message,
          }));
        },
      );
    },
    [isActive, onRecordInteraction, sessionId, unprotected],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={wsState === 'OPEN' ? 'success' : wsState === 'CONNECTING' ? 'warning' : 'neutral'}
            data-testid="ws-connection-badge"
          >
            WS: {wsState}
          </Badge>
          <Badge
            variant={isActive ? 'success' : 'neutral'}
            data-testid="canvas-phase-badge"
          >
            PHASE: {frame.phase}
          </Badge>
          <Badge variant={stageBadgeVariant(telemetry.stage)} data-testid="interaction-stage-badge">
            {telemetry.stage}
          </Badge>
          {unprotected ? (
            <Badge variant="warning" data-testid="boundary-mode-badge">
              BOUNDARY: UNPROTECTED
            </Badge>
          ) : (
            <Badge variant="info" data-testid="boundary-mode-badge">
              BOUNDARY: PROTECTED
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-700">
          <span data-testid="canvas-balance-display">
            Balance: <strong>{frame.balanceDisplay}</strong>
          </span>
          <span data-testid="drag-delta-badge">
            Delta X: <strong>{telemetry.dragDeltaX}px</strong>
          </span>
          <span data-testid="interaction-latency-badge">
            Latency: <strong>{telemetry.latencyMs}ms</strong>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-300 bg-slate-950 p-3 shadow-inner">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          data-testid="telemetry-canvas"
          data-phase={frame.phase}
          data-target-x={frame.targetX}
          data-target-y={frame.targetY}
          data-target-width={frame.targetWidth}
          data-target-height={frame.targetHeight}
          role="img"
          aria-label={`Live Canvas Telemetry Viewport in ${frame.phase} phase with balance ${frame.balanceDisplay}`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onClick={handleClick}
          className="mx-auto block cursor-crosshair rounded-md border border-slate-800 touch-none"
        />
      </div>

      {telemetry.lastError ? (
        <p className="text-xs text-amber-800" role="status">
          Telemetry persistence notice: {telemetry.lastError}
        </p>
      ) : null}
    </div>
  );
}
