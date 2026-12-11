import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export interface CanvasErrorBoundaryProps {
  children: ReactNode;
  onReset: () => void;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorName: string;
}

export class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  public state: CanvasErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    errorName: '',
  };

  public static getDerivedStateFromError(error: Error): CanvasErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unknown canvas numeric state invariant violation',
      errorName: error.name || 'CanvasInvariantError',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.warn('[CanvasErrorBoundary] Caught stream state fault:', error.message, info.componentStack);
    }
  }

  private handleReset = (): void => {
    this.props.onReset();
    this.setState({
      hasError: false,
      errorMessage: '',
      errorName: '',
    });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="canvas-exception-boundary"
          className="rounded-xl border-2 border-red-300 bg-red-50 p-6 text-red-950 shadow-sm"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white">
                <AlertOctagon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-red-950">
                    Canvas Exception Boundary Triggered
                  </h2>
                  <Badge variant="danger">{this.state.errorName}</Badge>
                </div>
                <p className="font-mono text-xs text-red-900" data-testid="canvas-boundary-error-detail">
                  {this.state.errorMessage}
                </p>
                <p className="text-sm text-red-800">
                  Rendering halted safely to prevent corrupted floating-point or scientific
                  notation state from propagating to user financial telemetry.
                </p>
              </div>
            </div>

            <Button
              variant="danger"
              size="md"
              onClick={this.handleReset}
              className="shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset Stream</span>
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
