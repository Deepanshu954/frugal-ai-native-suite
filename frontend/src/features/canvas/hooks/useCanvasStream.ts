import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INITIAL_SAFE_FRAME,
  type WsConnectionState,
} from '@/features/canvas/types/canvas.types';
import type { CanvasFrameMessage } from '@/lib/api';

function buildWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/canvas-stream`;
}

function normalizeFrame(partial: Partial<CanvasFrameMessage>, prev: CanvasFrameMessage): CanvasFrameMessage {
  const phase = partial.phase ?? prev.phase;
  const isActive = phase === 'ACTIVE';
  return {
    seq: partial.seq ?? prev.seq + 1,
    phase,
    balanceDisplay: partial.balanceDisplay ?? prev.balanceDisplay,
    targetX: partial.targetX ?? prev.targetX,
    targetY: partial.targetY ?? prev.targetY,
    targetWidth: partial.targetWidth ?? prev.targetWidth,
    targetHeight: partial.targetHeight ?? prev.targetHeight,
    targetColor: partial.targetColor ?? (isActive ? '#10b981' : '#64748b'),
    serverEpochMicros: partial.serverEpochMicros ?? Date.now() * 1000,
    corrupted: partial.corrupted ?? false,
  };
}

async function decodeWsPayload(data: unknown): Promise<string | null> {
  if (typeof data === 'string') {
    return data;
  }
  if (data instanceof Blob) {
    return data.text();
  }
  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(data);
  }
  return null;
}

export interface UseCanvasStreamResult {
  frame: CanvasFrameMessage;
  wsState: WsConnectionState;
  injectFrame: (partial: Partial<CanvasFrameMessage>) => void;
  resetStream: () => void;
  sendCommand: (action: 'TRIGGER_LOADING' | 'TRIGGER_ACTIVE' | 'INJECT_CORRUPTION') => void;
}

/**
 * Manages the WebSocket connection to /ws/canvas-stream and exposes
 * window.__FRUGAL_INJECT_FRAME__ for deterministic automation/testing.
 */
export function useCanvasStream(): UseCanvasStreamResult {
  const [frame, setFrame] = useState<CanvasFrameMessage>(INITIAL_SAFE_FRAME);
  const [wsState, setWsState] = useState<WsConnectionState>('CONNECTING');
  const wsRef = useRef<WebSocket | null>(null);

  const injectFrame = useCallback((partial: Partial<CanvasFrameMessage>) => {
    setFrame((prev) => normalizeFrame(partial, prev));
  }, []);

  const resetStream = useCallback(() => {
    setFrame({
      ...INITIAL_SAFE_FRAME,
      serverEpochMicros: Date.now() * 1000,
    });
  }, []);

  const sendCommand = useCallback(
    (action: 'TRIGGER_LOADING' | 'TRIGGER_ACTIVE' | 'INJECT_CORRUPTION') => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action }));
      }
      if (action === 'TRIGGER_LOADING') {
        injectFrame({ phase: 'LOADING', balanceDisplay: '12500.50', corrupted: false });
      } else if (action === 'TRIGGER_ACTIVE') {
        injectFrame({ phase: 'ACTIVE', balanceDisplay: '12500.50', corrupted: false });
      } else {
        injectFrame({ phase: 'ACTIVE', balanceDisplay: '1e+7', corrupted: true });
      }
    },
    [injectFrame],
  );

  useEffect(() => {
    window.__FRUGAL_INJECT_FRAME__ = (incoming) => {
      injectFrame(incoming);
    };
    return () => {
      delete window.__FRUGAL_INJECT_FRAME__;
    };
  }, [injectFrame]);

  useEffect(() => {
    if (typeof WebSocket === 'undefined') {
      setWsState('CLOSED');
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;

    try {
      socket = new WebSocket(buildWebSocketUrl());
      socket.binaryType = 'arraybuffer';
      wsRef.current = socket;

      socket.onopen = () => {
        if (!cancelled) {
          setWsState('OPEN');
        }
      };

      socket.onmessage = (event) => {
        void decodeWsPayload(event.data).then((text) => {
          if (cancelled || !text) {
            return;
          }
          try {
            const parsed = JSON.parse(text) as Partial<CanvasFrameMessage>;
            setFrame((prev) => normalizeFrame(parsed, prev));
          } catch {
            // Ignore malformed non-JSON heartbeat payloads
          }
        });
      };

      socket.onerror = () => {
        if (!cancelled) {
          setWsState('ERROR');
        }
      };

      socket.onclose = () => {
        if (!cancelled) {
          setWsState('CLOSED');
        }
      };
    } catch {
      setWsState('ERROR');
    }

    return () => {
      cancelled = true;
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        socket.close(1000, 'cleanup');
      }
      wsRef.current = null;
    };
  }, []);

  return {
    frame,
    wsState,
    injectFrame,
    resetStream,
    sendCommand,
  };
}
