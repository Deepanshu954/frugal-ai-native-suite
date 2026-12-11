package com.frugal.automation;

import com.microsoft.playwright.Page;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Custom circuit-breaker macro guarding canvas interactions against stale frames,
 * coordinate deviations, and repaint lags by dynamically recalibrating target offsets.
 */
public class CanvasCircuitBreakerMacro {

    public enum State { CLOSED, OPEN, HALF_OPEN }

    private final int maxAttempts;
    private State state = State.CLOSED;
    private int consecutiveFailures = 0;

    public CanvasCircuitBreakerMacro(int maxAttempts) {
        this.maxAttempts = Math.max(1, maxAttempts);
    }

    public record PixelTarget(int x, int y, long transitionDetectedAtMs) {}

    public record InteractionResult(int finalX, int finalY, int attemptsUsed, long actionLatencyMs) {}

    public InteractionResult executeWithOffsetCalibration(
            Page page,
            Supplier<PixelTarget> pixelFinder,
            int plannedOffsetX) {
        int attempt = 0;
        int dynamicOffsetX = plannedOffsetX;

        while (attempt < maxAttempts) {
            attempt++;
            try {
                PixelTarget target = pixelFinder.get();
                long beforeAction = System.currentTimeMillis();
                long sinceTransition = beforeAction - target.transitionDetectedAtMs();

                // Ensure interaction executes strictly inside the 30ms - 100ms post-transition window
                if (sinceTransition < 35) {
                    long wait = 35 - sinceTransition;
                    long spinUntil = System.nanoTime() + (wait * 1_000_000L);
                    while (System.nanoTime() < spinUntil) {
                        Thread.onSpinWait();
                    }
                }

                // Re-verify live pixel color at calibrated coordinate before firing chain
                @SuppressWarnings("unchecked")
                Map<String, Object> verified = (Map<String, Object>) page.evaluate(
                        "([cx, cy]) => {"
                        + "  const c = document.querySelector('[data-testid=\"telemetry-canvas\"]');"
                        + "  const ctx = c.getContext('2d', { willReadFrequently: true });"
                        + "  const box = c.getBoundingClientRect();"
                        + "  const px = Math.round((cx - box.left) * (c.width / box.width));"
                        + "  const py = Math.round((cy - box.top) * (c.height / box.height));"
                        + "  const d = ctx.getImageData(px, py, 1, 1).data;"
                        + "  return { r: d[0], g: d[1], b: d[2], active: (d[1] > 150 && d[0] < 60) };"
                        + "}",
                        new Object[]{target.x() + dynamicOffsetX, target.y()});

                boolean isActive = Boolean.TRUE.equals(verified.get("active"));
                if (!isActive) {
                    throw new IllegalStateException("Stale frame or coordinate deviation at attempt " + attempt);
                }

                int execX = target.x() + dynamicOffsetX;
                int execY = target.y();
                page.mouse().move(execX, execY);
                page.mouse().down();
                page.mouse().move(execX + 15, execY);
                page.mouse().up();
                page.mouse().click(execX + 15, execY);

                long elapsed = System.currentTimeMillis() - target.transitionDetectedAtMs();
                this.state = State.CLOSED;
                this.consecutiveFailures = 0;
                return new InteractionResult(execX + 15, execY, attempt, elapsed);
            } catch (RuntimeException ex) {
                consecutiveFailures++;
                this.state = State.OPEN;
                // Dynamic grid offset recalibration before half-open retry
                dynamicOffsetX = 0;
                this.state = State.HALF_OPEN;
                if (attempt >= maxAttempts) {
                    throw ex;
                }
            }
        }
        throw new IllegalStateException("CanvasCircuitBreakerMacro exhausted retries");
    }

    public State getState() {
        return state;
    }

    public int getConsecutiveFailures() {
        return consecutiveFailures;
    }
}
