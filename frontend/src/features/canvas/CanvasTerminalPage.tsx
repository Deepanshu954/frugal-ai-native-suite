import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Play, ShieldAlert, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import {
  extractApiErrorMessage,
  fetchCanvasInteractions,
  recordCanvasInteraction,
  triggerCanvasCorruption,
  type RecordCanvasInteractionRequest,
} from '@/lib/api';
import { CanvasErrorBoundary } from './components/CanvasErrorBoundary';
import { CanvasTelemetryViewport } from './components/CanvasTelemetryViewport';
import { useCanvasStream } from './hooks/useCanvasStream';

export const CANVAS_INTERACTIONS_KEY = ['canvas', 'interactions'] as const;

export function CanvasTerminalPage() {
  const [searchParams] = useSearchParams();
  const unprotected = searchParams.get('boundary') === 'unprotected';
  const queryClient = useQueryClient();

  const [sessionId] = useState(
    () => `session-${Math.random().toString(16).slice(2, 10)}`,
  );

  const { frame, wsState, injectFrame, resetStream, sendCommand } = useCanvasStream();

  const { data: interactions = [], isError: historyError, error: historyErrObj } = useQuery({
    queryKey: CANVAS_INTERACTIONS_KEY,
    queryFn: fetchCanvasInteractions,
    retry: false,
  });

  const handleRecordInteraction = useCallback(
    async (payload: RecordCanvasInteractionRequest): Promise<string | null> => {
      try {
        const saved = await recordCanvasInteraction(payload);
        toast.success(
          `Interaction recorded (${payload.dragDeltaX}px X drag, ${payload.latencyMs}ms)`,
        );
        void queryClient.invalidateQueries({ queryKey: CANVAS_INTERACTIONS_KEY });
        return saved.id;
      } catch (err) {
        const msg = extractApiErrorMessage(err);
        toast.warning(`Interaction completed locally; backend log skipped: ${msg}`);
        return null;
      }
    },
    [queryClient],
  );

  const handleSimulateCorruption = useCallback(() => {
    // Broadcast via backend best-effort AND inject locally so boundary trips immediately
    void triggerCanvasCorruption('1e+7').catch(() => undefined);
    injectFrame({
      phase: 'ACTIVE',
      balanceDisplay: '1e+7',
      corrupted: true,
    });
  }, [injectFrame]);

  const boundaryToggleHref = useMemo(
    () => (unprotected ? '/canvas' : '/canvas?boundary=unprotected'),
    [unprotected],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="info">Q1 Race &amp; State Integrity</Badge>
            <span className="font-mono text-xs text-slate-600">ws/canvas-stream</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dynamic HTML5 Canvas Terminal
          </h1>
          <p className="text-sm text-slate-600">
            Transition from Slate (<code className="font-mono">#64748b</code>) loading to
            Emerald (<code className="font-mono">#10b981</code>) active, then execute Hover
            &rarr; Drag &ge; 12px X &rarr; Click inside the target rectangle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={boundaryToggleHref}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {unprotected ? 'Enable ErrorBoundary Guard' : 'Switch to ?boundary=unprotected'}
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Live Canvas Telemetry Stream</CardTitle>
            <CardDescription>
              Strict numeric guard validates <code className="font-mono">balanceDisplay</code>{' '}
              against <code className="font-mono">/^\d+(\.\d&#123;1,2&#125;)?$/</code>.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => sendCommand('TRIGGER_LOADING')}
            >
              Force LOADING
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => sendCommand('TRIGGER_ACTIVE')}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Force ACTIVE
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleSimulateCorruption}
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Simulate Corrupted Frame (1e+7)
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <CanvasErrorBoundary onReset={resetStream}>
            <CanvasTelemetryViewport
              frame={frame}
              wsState={wsState}
              unprotected={unprotected}
              sessionId={sessionId}
              onRecordInteraction={handleRecordInteraction}
            />
          </CanvasErrorBoundary>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recorded Canvas Interaction Telemetry</CardTitle>
          <CardDescription>
            Persisted <code className="font-mono">POST /api/v1/canvas/interactions</code> events.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {historyError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{extractApiErrorMessage(historyErrObj)}</span>
            </div>
          ) : interactions.length === 0 ? (
            <p className="text-sm text-slate-600">
              No interactions recorded yet. Wait for ACTIVE emerald state, hover inside the target
              box, drag &ge; 12px horizontally, and click to persist telemetry.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-4 font-semibold">Seq</th>
                    <th className="py-2 pr-4 font-semibold">Action</th>
                    <th className="py-2 pr-4 font-semibold">Drag Delta X</th>
                    <th className="py-2 pr-4 font-semibold">Latency</th>
                    <th className="py-2 pr-4 font-semibold">Boundary</th>
                    <th className="py-2 font-semibold">Session</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {interactions.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-4">#{row.sequenceNum}</td>
                      <td className="py-2 pr-4">{row.actionType}</td>
                      <td className="py-2 pr-4">{row.dragDeltaX}px</td>
                      <td className="py-2 pr-4">{row.latencyMs}ms</td>
                      <td className="py-2 pr-4">
                        <Badge variant={row.boundaryStatus === 'PROTECTED' ? 'success' : 'warning'}>
                          {row.boundaryStatus}
                        </Badge>
                      </td>
                      <td className="py-2 text-slate-600">{row.sessionId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default CanvasTerminalPage;
