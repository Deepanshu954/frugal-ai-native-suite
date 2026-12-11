import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  extractApiErrorMessage,
  type ReplayAuditEventResponse,
  type TransactionChallengeResponse,
} from '@/lib/api';
import { useInitiateChallenge, useReplayAudit } from './hooks/useReplayAudit';

type EventFilter =
  | 'ALL'
  | 'CHALLENGE_ISSUED'
  | 'SECURE_UPDATE_COMMITTED'
  | 'REPLAY_REJECTED'
  | 'VULNERABLE_REPLAY_ACCEPTED';

function eventBadgeVariant(eventType: string): BadgeVariant {
  switch (eventType) {
    case 'CHALLENGE_ISSUED':
      return 'info';
    case 'SECURE_UPDATE_COMMITTED':
      return 'success';
    case 'REPLAY_REJECTED':
      return 'danger';
    case 'VULNERABLE_REPLAY_ACCEPTED':
      return 'warning';
    default:
      return 'danger';
  }
}

function httpStatusVariant(status: number): BadgeVariant {
  if (status >= 200 && status < 300) {
    return 'success';
  }
  if (status === 409) {
    return 'danger';
  }
  return 'warning';
}

export function ReplayMonitorPage() {
  const [pollingEnabled, setPollingEnabled] = useState(true);
  const [filter, setFilter] = useState<EventFilter>('ALL');

  const [amountInput, setAmountInput] = useState('250.00');
  const [currencyInput, setCurrencyInput] = useState('USD');
  const [descriptionInput, setDescriptionInput] = useState('Sandbox Ledger Transfer');
  const [latestChallenge, setLatestChallenge] = useState<TransactionChallengeResponse | null>(null);
  const [formValidationError, setFormValidationError] = useState<string | null>(null);

  const {
    data: auditEvents = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useReplayAudit(pollingEnabled);

  const initiateMutation = useInitiateChallenge();

  const counts = useMemo(() => {
    const summary = {
      CHALLENGE_ISSUED: 0,
      SECURE_UPDATE_COMMITTED: 0,
      REPLAY_REJECTED: 0,
      VULNERABLE_REPLAY_ACCEPTED: 0,
    };
    for (const evt of auditEvents) {
      if (evt.eventType in summary) {
        summary[evt.eventType as keyof typeof summary] += 1;
      }
    }
    return summary;
  }, [auditEvents]);

  const filteredEvents = useMemo<ReplayAuditEventResponse[]>(() => {
    if (filter === 'ALL') {
      return auditEvents;
    }
    return auditEvents.filter((evt) => evt.eventType === filter);
  }, [auditEvents, filter]);

  const handleChallengeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormValidationError(null);

    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0.01) {
      setFormValidationError('Amount must be a valid decimal >= 0.01.');
      return;
    }
    const cleanCurrency = currencyInput.trim().toUpperCase();
    if (cleanCurrency.length < 3 || cleanCurrency.length > 16) {
      setFormValidationError('Currency must be 3 to 16 characters (e.g., USD).');
      return;
    }
    const cleanDescription = descriptionInput.trim();
    if (!cleanDescription) {
      setFormValidationError('Description is required.');
      return;
    }

    try {
      const challenge = await initiateMutation.mutateAsync({
        amount: parsedAmount,
        currency: cleanCurrency,
        description: cleanDescription,
      });
      setLatestChallenge(challenge);
      toast.success(`Challenge issued for ${challenge.externalTxRef}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="info">Q2 Cryptographic Security</Badge>
            <span className="font-mono text-xs text-slate-600">
              HMAC-SHA512 + Single-Use Nonce
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Cryptographic Replay Gateway Monitor
          </h1>
          <p className="text-sm text-slate-600">
            Inspect live <code className="font-mono">CHALLENGE_ISSUED</code>,{' '}
            <code className="font-mono">SECURE_UPDATE_COMMITTED (200)</code>,{' '}
            <code className="font-mono">REPLAY_REJECTED (409)</code>, and{' '}
            <code className="font-mono">VULNERABLE_REPLAY_ACCEPTED (200)</code> audit events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPollingEnabled((prev) => !prev)}
            aria-pressed={pollingEnabled}
          >
            {pollingEnabled ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause Polling (2s)</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume Polling</span>
              </>
            )}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Audit</span>
          </Button>
        </div>
      </div>

      <section aria-label="Replay audit metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-600">Challenges Issued (201)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-700">
            {counts.CHALLENGE_ISSUED}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-600">Secure Commits (200)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
            {counts.SECURE_UPDATE_COMMITTED}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-600">Replays Rejected (409)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-red-700">
            {counts.REPLAY_REJECTED}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-600">Vulnerable Node Alerts (200)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700">
            {counts.VULNERABLE_REPLAY_ACCEPTED}
          </p>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Initiate POST Challenge
            </CardTitle>
            <CardDescription>
              Calls <code className="font-mono">POST /api/v1/transactions</code> to issue a fresh
              single-use nonce, salt, and microsecond server timestamp.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={(e) => void handleChallengeSubmit(e)} className="space-y-3.5" noValidate>
              <div>
                <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-700">
                  Amount
                </label>
                <input
                  id="tx-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  required
                />
              </div>

              <div>
                <label htmlFor="tx-currency" className="block text-xs font-medium text-slate-700">
                  Currency
                </label>
                <input
                  id="tx-currency"
                  name="currency"
                  type="text"
                  maxLength={16}
                  value={currencyInput}
                  onChange={(e) => setCurrencyInput(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  required
                />
              </div>

              <div>
                <label htmlFor="tx-description" className="block text-xs font-medium text-slate-700">
                  Description
                </label>
                <input
                  id="tx-description"
                  name="description"
                  type="text"
                  maxLength={255}
                  value={descriptionInput}
                  onChange={(e) => setDescriptionInput(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  required
                />
              </div>

              {formValidationError ? (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {formValidationError}
                </p>
              ) : null}

              {initiateMutation.isError ? (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-800"
                >
                  {extractApiErrorMessage(initiateMutation.error)}
                </div>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={initiateMutation.isPending}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {initiateMutation.isPending ? 'Issuing Challenge...' : 'Initiate POST Challenge'}
                </span>
              </Button>
            </form>

            {latestChallenge ? (
              <div
                data-testid="latest-challenge-card"
                className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Challenge Ready
                  </span>
                  <Badge variant="info">{latestChallenge.status}</Badge>
                </div>
                <dl className="space-y-1 font-mono text-[11px] text-slate-800">
                  <div>
                    <dt className="inline text-slate-600">ID: </dt>
                    <dd className="inline break-all">{latestChallenge.id}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-600">Ref: </dt>
                    <dd className="inline">{latestChallenge.externalTxRef}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-600">Nonce: </dt>
                    <dd className="inline break-all">{latestChallenge.challengeNonce}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-600">Salt: </dt>
                    <dd className="inline">{latestChallenge.salt}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-600">Micros: </dt>
                    <dd className="inline">{latestChallenge.serverTimestampMicros}</dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Live Cryptographic Audit Stream</CardTitle>
              <CardDescription>
                Real-time log from <code className="font-mono">GET /api/v1/transactions/audit</code>.
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter audit events">
              {(
                [
                  'ALL',
                  'CHALLENGE_ISSUED',
                  'SECURE_UPDATE_COMMITTED',
                  'REPLAY_REJECTED',
                  'VULNERABLE_REPLAY_ACCEPTED',
                ] as EventFilter[]
              ).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFilter(option)}
                  aria-pressed={filter === option}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    filter === option
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent>
            {isLoading ? (
              <div className="space-y-2.5" aria-busy="true">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : isError ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{extractApiErrorMessage(error)}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => void refetch()}>
                  Retry
                </Button>
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <ShieldAlert className="mx-auto h-6 w-6 text-slate-500" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-slate-800">
                  No matching audit events recorded
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Initiate a POST challenge or run the Q2 RestAssured replay suite to populate
                  live cryptographic telemetry.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs" data-testid="replay-audit-table">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 pr-4 font-semibold">Event Type</th>
                      <th className="py-2.5 pr-4 font-semibold">Status</th>
                      <th className="py-2.5 pr-4 font-semibold">Transaction ID</th>
                      <th className="py-2.5 pr-4 font-semibold">Masked HMAC</th>
                      <th className="py-2.5 pr-4 font-semibold">Detail</th>
                      <th className="py-2.5 font-semibold">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEvents.map((evt) => (
                      <tr key={evt.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-4">
                          <Badge variant={eventBadgeVariant(evt.eventType)}>
                            {evt.eventType}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={httpStatusVariant(evt.httpStatus)}>
                            {evt.httpStatus}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-700">
                          {evt.transactionId}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-700">
                          {evt.maskedHmac || 'none'}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-800">{evt.detail}</td>
                        <td className="py-2.5 font-mono text-[11px] text-slate-600">
                          {new Date(evt.createdAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default ReplayMonitorPage;
