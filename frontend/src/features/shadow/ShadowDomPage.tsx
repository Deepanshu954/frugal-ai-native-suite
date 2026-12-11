import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Lock, RefreshCw, Shield } from 'lucide-react';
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
  LEDGER_AUTHORIZED_EVENT,
  generateObfuscatedClass,
  registerShadowDomElements,
  type LedgerAuthorizedDetail,
} from './customElements';

export function ShadowDomPage() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [obfuscatedClass, setObfuscatedClass] = useState<string>(() =>
    generateObfuscatedClass(),
  );
  const [mountRevision, setMountRevision] = useState(0);
  const [authorized, setAuthorized] = useState(false);
  const [dispatchedAt, setDispatchedAt] = useState<string | null>(null);

  useEffect(() => {
    registerShadowDomElements();

    const host = hostRef.current;
    if (!host) {
      return;
    }

    host.innerHTML = '';
    const portal = document.createElement('enterprise-portal');
    portal.setAttribute('data-obfuscated-class', obfuscatedClass);

    const handleAuthorized = (event: Event) => {
      const customEvent = event as CustomEvent<LedgerAuthorizedDetail>;
      setAuthorized(true);
      setDispatchedAt(customEvent.detail?.dispatchedAt ?? new Date().toISOString());
    };

    host.addEventListener(LEDGER_AUTHORIZED_EVENT, handleAuthorized);
    host.appendChild(portal);

    return () => {
      host.removeEventListener(LEDGER_AUTHORIZED_EVENT, handleAuthorized);
      host.innerHTML = '';
    };
  }, [obfuscatedClass, mountRevision]);

  const handleRegenerateBoundary = useCallback(() => {
    setObfuscatedClass(generateObfuscatedClass());
    setMountRevision((prev) => prev + 1);
    setAuthorized(false);
    setDispatchedAt(null);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="info">Q3 Closed-Boundary Encapsulation</Badge>
            <span className="font-mono text-xs text-slate-600">
              Open &rarr; Closed &rarr; Open Shadow DOM
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Closed Shadow DOM &amp; Accessibility Playground
          </h1>
          <p className="text-sm text-slate-600">
            Authentic custom elements encapsulating a{' '}
            <code className="font-mono">closed</code> Shadow Root with a per-mount regenerating{' '}
            <code className="font-mono">obfuscated_&lt;hex&gt;</code> class and semantic AXTree
            dispatch.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleRegenerateBoundary}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Regenerate Obfuscated Boundary</span>
        </Button>
      </div>

      <div
        role="status"
        aria-live="polite"
        data-testid="shadow-status-banner"
        className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          authorized
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
            : 'border-slate-200 bg-white text-slate-800'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {authorized ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          ) : (
            <Lock className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
          )}
          <span className="text-sm font-semibold">
            {authorized
              ? 'Ledger Authorization Dispatched'
              : 'Awaiting Ledger Authorization inside sealed closed-boundary terminal'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <Badge variant={authorized ? 'success' : 'neutral'} data-testid="qa-state-badge">
            data-qa-state=&quot;{authorized ? 'authorized' : 'unlocked-token'}&quot;
          </Badge>
          {dispatchedAt ? (
            <span className="text-emerald-800">
              {new Date(dispatchedAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Live Encapsulated Payment Terminal</CardTitle>
            <CardDescription>
              Click &ldquo;Authorize Ledger Funds&rdquo; inside the deepest open shadow root to
              dispatch a composed cross-boundary event.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div ref={hostRef} data-testid="shadow-portal-host" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Boundary Topology
            </CardTitle>
            <CardDescription>
              Active custom element nesting and dynamic obfuscation metadata.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">1. Outer Host (Open)</p>
              <p className="mt-1 font-mono text-slate-900">&lt;enterprise-portal&gt;</p>
            </div>
            <div className="rounded-md border border-red-200 bg-red-50/70 p-3">
              <p className="font-semibold text-red-900">2. Sealed Vault (Closed ShadowRoot)</p>
              <p className="mt-1 break-all font-mono text-red-950" data-testid="obfuscated-class-display">
                &lt;payment-terminal class=&quot;{obfuscatedClass}&quot;&gt;
              </p>
              <p className="mt-1 text-[11px] text-red-800">
                element.shadowRoot === null
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">3. Inner Sandbox (Open)</p>
              <p className="mt-1 font-mono text-slate-900">
                &lt;security-sandbox id=&quot;iframe-sandbox-wrapper&quot;&gt;
              </p>
            </div>
            <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-3">
              <p className="font-semibold text-emerald-900">4. Accessible Target Control</p>
              <p className="mt-1 font-mono text-emerald-950">
                button.trigger-finalize[aria-label=&quot;Authorize Ledger Funds&quot;]
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default ShadowDomPage;
