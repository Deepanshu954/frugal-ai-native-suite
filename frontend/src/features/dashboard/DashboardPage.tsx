import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { extractApiErrorMessage } from '@/lib/api';
import { useBackendHealth } from './hooks/useBackendHealth';

interface ModuleCardConfig {
  id: string;
  badge: string;
  title: string;
  description: string;
  route: string;
  ctaLabel: string;
  protocol: string;
  icon: typeof Cpu;
}

const TESTBED_MODULES: ModuleCardConfig[] = [
  {
    id: 'q1',
    badge: 'Q1 Telemetry',
    title: 'Dynamic HTML5 Canvas Terminal',
    description:
      'Connects to the live WebSocket frame stream, transitions target state from Slate (#64748b) loading to Emerald (#10b981) active, validates Hover -> Drag >= 12px X -> Click chains, and enforces a strict ErrorBoundary against 1e+7 scientific notation corruption.',
    route: '/canvas',
    ctaLabel: 'Open Q1 Canvas Terminal',
    protocol: 'ws://.../ws/canvas-stream',
    icon: Cpu,
  },
  {
    id: 'q2',
    badge: 'Q2 Security',
    title: 'Cryptographic Replay Gateway Monitor',
    description:
      'Polls live challenge issuance, HMAC-SHA512 authenticated mutations, 409 Conflict replay rejections, and simulated vulnerable-node 200 OK alerts across /api/v1/transactions/audit.',
    route: '/replay',
    ctaLabel: 'Open Q2 Replay Monitor',
    protocol: 'GET /api/v1/transactions/audit',
    icon: ShieldCheck,
  },
  {
    id: 'q3',
    badge: 'Q3 Accessibility',
    title: 'Closed Shadow DOM Playground',
    description:
      'Mounts nested open -> closed -> open custom element boundaries with per-reload regenerating obfuscated_hex classes, deep trigger controls, and aria-live="polite" ledger dispatch announcements.',
    route: '/shadow',
    ctaLabel: 'Open Q3 Shadow Playground',
    protocol: '<enterprise-portal> -> closed -> <security-sandbox>',
    icon: Lock,
  },
];

export function DashboardPage() {
  const { data: health, isLoading, isError, error, refetch, isFetching } = useBackendHealth();

  const isUp = health?.status === 'UP';

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge variant="info">Command Center</Badge>
            <span className="font-mono text-xs text-slate-600">v1.0.0</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Frugal AI-Native Engineering Workbench
          </h1>
          <p className="max-w-2xl text-sm text-slate-600">
            Interactive diagnostic testbed for WebSocket Canvas race conditions, HMAC-SHA512
            single-use nonce replay guards, and closed-boundary Shadow DOM accessibility traversal.
          </p>
        </div>

        <div
          className="flex flex-col items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:min-w-[260px]"
          aria-live="polite"
        >
          <div className="flex w-full items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              Backend Actuator
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
              aria-label="Refresh backend health status"
              className="h-7 px-2"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>

          {isLoading ? (
            <Skeleton className="h-6 w-36" />
          ) : isError ? (
            <div className="space-y-1.5" role="alert">
              <Badge variant="danger" data-testid="actuator-status-badge">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                OFFLINE / UNREACHABLE
              </Badge>
              <p className="text-xs text-red-700">{extractApiErrorMessage(error)}</p>
            </div>
          ) : (
            <div className="space-y-1">
              <Badge
                variant={isUp ? 'success' : 'warning'}
                data-testid="actuator-status-badge"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                STATUS: {health?.status ?? 'UNKNOWN'}
              </Badge>
              <p className="font-mono text-xs text-slate-600">/actuator/health</p>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="modules-heading" className="text-lg font-semibold text-slate-900">
            Evaluation Modules (Q1 &ndash; Q3)
          </h2>
          <span className="font-mono text-xs text-slate-600">3 active verification suites</span>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {TESTBED_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Card key={mod.id} className="flex flex-col justify-between transition-shadow hover:shadow-md">
                <div>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <Badge variant="neutral">{mod.badge}</Badge>
                      <Icon className="h-4 w-4 text-blue-600" aria-hidden="true" />
                    </div>
                    <CardTitle className="pt-2">{mod.title}</CardTitle>
                    <CardDescription>{mod.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">
                      {mod.protocol}
                    </div>
                  </CardContent>
                </div>
                <CardFooter>
                  <Link
                    to={mod.route}
                    className="inline-flex w-full items-center justify-between rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    <span>{mod.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      {health?.components && Object.keys(health.components).length > 0 ? (
        <section aria-labelledby="components-heading">
          <Card>
            <CardHeader>
              <CardTitle id="components-heading">Actuator Component Diagnostics</CardTitle>
              <CardDescription>
                Live health sub-checks reported by Spring Boot Management API.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(health.components).map(([name, comp]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                  >
                    <span className="font-mono text-xs font-medium text-slate-800">{name}</span>
                    <Badge variant={comp.status === 'UP' ? 'success' : 'danger'}>
                      {comp.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      ) : null}

      <section aria-labelledby="endpoints-heading">
        <Card>
          <CardHeader>
            <CardTitle id="endpoints-heading">System Contract &amp; API Surface</CardTitle>
            <CardDescription>
              Direct routes proxied from Vite dev server (:5173) to Spring Boot (:8080).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: 'Canvas WebSocket', endpoint: 'ws://localhost:8080/ws/canvas-stream' },
                { label: 'Canvas Telemetry POST', endpoint: 'POST /api/v1/canvas/interactions' },
                { label: 'Replay Challenge POST', endpoint: 'POST /api/v1/transactions' },
                { label: 'Replay Guard PUT', endpoint: 'PUT /api/v1/transactions/{id}' },
                { label: 'Vulnerable Fixture PUT', endpoint: 'PUT /api/v1/vulnerable-transactions/{id}' },
                { label: 'OpenAPI / Swagger UI', endpoint: 'GET /swagger-ui.html' },
              ].map((item) => (
                <div
                  key={item.endpoint}
                  className="rounded-md border border-slate-200 bg-slate-50 p-3"
                >
                  <p className="text-xs font-medium text-slate-600">{item.label}</p>
                  <p className="mt-1 font-mono text-xs text-slate-900">{item.endpoint}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default DashboardPage;
