import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { Layout } from '@/components/Layout';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const CanvasTerminalPage = lazy(() => import('@/features/canvas/CanvasTerminalPage'));
const ReplayMonitorPage = lazy(() => import('@/features/replay/ReplayMonitorPage'));
const ShadowDomPage = lazy(() => import('@/features/shadow/ShadowDomPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function NotFoundView() {
  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>Route Not Found</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-slate-600">
          The requested engineering console route does not exist.
        </p>
        <Link
          to="/"
          className="inline-flex items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          Return to Dashboard
        </Link>
      </CardContent>
    </Card>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Layout>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/canvas" element={<CanvasTerminalPage />} />
              <Route path="/replay" element={<ReplayMonitorPage />} />
              <Route path="/shadow" element={<ShadowDomPage />} />
              <Route path="*" element={<NotFoundView />} />
            </Routes>
          </Suspense>
        </Layout>
        <Toaster position="bottom-right" richColors />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
