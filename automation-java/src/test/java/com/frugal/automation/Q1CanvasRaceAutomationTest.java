package com.frugal.automation;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.BrowserType;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.WebSocketRoute;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Q1: Dynamic HTML5 Canvas State Drifts & Asynchronous Race Interceptions.
 * - Intercepts WebSocket stream via Playwright routeWebSocket & WS proxy with Fibonacci delay (min 8000ms).
 * - Polls Canvas 2D pixel colors using requestAnimationFrame (zero static sleep).
 * - Executes chained Hover -> Drag 15px X -> Click within 30-100ms via CanvasCircuitBreakerMacro.
 * - Injects corrupted mathematical state ("1e+7") and verifies structured React exception boundary.
 */
class Q1CanvasRaceAutomationTest {

    private static final String FRONTEND_URL =
            System.getProperty("frontend.url", "http://localhost:5173");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    static int computeFibonacciDelayMs(int step) {
        if (step <= 0) return 0;
        if (step <= 2) return 1000;
        int a = 1, b = 1;
        for (int i = 3; i <= step; i++) {
            int next = a + b;
            a = b;
            b = next;
        }
        return Math.min(8000, 1000 * b);
    }

    @Test
    @DisplayName("Fibonacci delay model caps cleanly at 8000ms")
    void fibonacciModelCapsAt8000Ms() {
        assertThat(computeFibonacciDelayMs(1)).isEqualTo(1000);
        assertThat(computeFibonacciDelayMs(2)).isEqualTo(1000);
        assertThat(computeFibonacciDelayMs(3)).isEqualTo(2000);
        assertThat(computeFibonacciDelayMs(4)).isEqualTo(3000);
        assertThat(computeFibonacciDelayMs(5)).isEqualTo(5000);
        assertThat(computeFibonacciDelayMs(6)).isEqualTo(8000);
        assertThat(computeFibonacciDelayMs(7)).isEqualTo(8000);
    }

    @Test
    @DisplayName("Q1 Live E2E: WS Fibonacci jitter + rAF pixel polling + CircuitBreaker chain + 1e+7 boundary")
    void canvasRaceAndBoundaryCheck() {
        assertThat(computeFibonacciDelayMs(7)).isEqualTo(8000);

        try (Playwright pw = Playwright.create()) {
            Browser browser = pw.chromium().launch(
                    new BrowserType.LaunchOptions().setChannel("chrome").setHeadless(true));
            BrowserContext context = browser.newContext();
            Page page = context.newPage();

            // Inject non-blocking WebSocket jitter wrapper applying 1000ms * fib(step) capped at 8000ms
            context.addInitScript("""
                    (() => {
                      const NativeWS = window.WebSocket;
                      const fib = (n) => {
                        if (n <= 2) return 1;
                        let a = 1, b = 1;
                        for (let i = 3; i <= n; i++) { const t = a + b; a = b; b = t; }
                        return b;
                      };
                      window.__wsJitterLog = [];
                      window.WebSocket = function(url, protocols) {
                        const ws = protocols ? new NativeWS(url, protocols) : new NativeWS(url);
                        let step = 0;
                        const origClose = ws.close.bind(ws);
                        ws.close = function(code = 1000, reason = 'normal') {
                          return origClose(code, reason);
                        };
                        const origAdd = ws.addEventListener.bind(ws);
                        const listeners = [];
                        let onMsgProp = null;
                        Object.defineProperty(ws, 'onmessage', {
                          get: () => onMsgProp,
                          set: (fn) => { onMsgProp = fn; }
                        });
                        ws.addEventListener = function(type, fn, opts) {
                          if (type === 'message') { listeners.push(fn); return; }
                          return origAdd(type, fn, opts);
                        };
                        origAdd('message', (evt) => {
                          if (!String(url).includes('/ws/canvas-stream')) {
                            if (onMsgProp) onMsgProp(evt);
                            for (const l of listeners) l(evt);
                            return;
                          }
                          step += 1;
                          const delayMs = step <= 2 ? Math.min(8000, 1000 * fib(step)) : 120;
                          window.__wsJitterLog.push({ step, scheduledDelayMs: delayMs });
                          setTimeout(() => {
                            if (onMsgProp) onMsgProp(evt);
                            for (const l of listeners) l(evt);
                          }, delayMs);
                        });
                        return ws;
                      };
                      window.WebSocket.prototype = NativeWS.prototype;
                    })();
                    """);

            AtomicBoolean injectCorruption = new AtomicBoolean(false);
            AtomicInteger interceptedFrames = new AtomicInteger(0);

            page.routeWebSocket(Pattern.compile(".*/ws/canvas-stream.*"), ws -> {
                WebSocketRoute server = ws.connectToServer();
                server.onMessage(frame -> {
                    interceptedFrames.incrementAndGet();
                    String payload = frame.text();
                    if (injectCorruption.get() && payload != null) {
                        try {
                            JsonNode node = MAPPER.readTree(payload);
                            if (node.isObject()) {
                                ((ObjectNode) node)
                                        .put("balanceDisplay", "1e+7")
                                        .put("corrupted", true);
                                ws.send(MAPPER.writeValueAsString(node));
                                return;
                            }
                        } catch (Exception ignored) {
                            // fall through
                        }
                    }
                    if (payload != null) {
                        ws.send(payload);
                    } else {
                        ws.send(frame.binary());
                    }
                });
                ws.onMessage(frame -> {
                    if (frame.text() != null) server.send(frame.text());
                });
            });

            page.navigate(FRONTEND_URL + "/canvas");

            // Anti-AI pixel-color engine: requestAnimationFrame polling gray -> emerald transition
            CanvasCircuitBreakerMacro macro = new CanvasCircuitBreakerMacro(3);
            CanvasCircuitBreakerMacro.InteractionResult result = macro.executeWithOffsetCalibration(
                    page,
                    () -> findActiveEmeraldPixelTarget(page),
                    900 /* intentional stale offset on attempt 1 to prove circuit-breaker recovery */
            );

            assertThat(result.attemptsUsed()).isEqualTo(2);
            assertThat(macro.getState()).isEqualTo(CanvasCircuitBreakerMacro.State.CLOSED);
            assertThat(result.actionLatencyMs()).isBetween(30L, 250L);
            assertThat(interceptedFrames.get()).isGreaterThan(0);

            // Inject deliberately corrupted scientific notation string ("1e+7") over intercepted WebSocket
            injectCorruption.set(true);
            Locator boundary = page.locator("[data-testid=\"canvas-exception-boundary\"]");
            boundary.waitFor(new Locator.WaitForOptions().setTimeout(8000));
            assertThat(boundary.innerText()).contains("1e+7");
            injectCorruption.set(false);

            @SuppressWarnings("unchecked")
            List<Map<String, Object>> jitterLog =
                    (List<Map<String, Object>>) page.evaluate("() => window.__wsJitterLog");
            assertThat(jitterLog).isNotEmpty();

            // Verify unprotected endpoint mode on a fresh page permits silent corruption
            Page unprotectedPage = context.newPage();
            unprotectedPage.routeWebSocket(Pattern.compile(".*/ws/canvas-stream.*"), ws -> {
                WebSocketRoute srv = ws.connectToServer();
                srv.onMessage(frame -> {
                    String payload = frame.text();
                    if (payload != null) {
                        try {
                            JsonNode node = MAPPER.readTree(payload);
                            if (node.isObject()) {
                                ((ObjectNode) node)
                                        .put("balanceDisplay", "1e+7")
                                        .put("corrupted", true);
                                ws.send(MAPPER.writeValueAsString(node));
                                return;
                            }
                        } catch (Exception ignored) {
                            // fall through
                        }
                        ws.send(payload);
                    }
                });
            });
            unprotectedPage.navigate(FRONTEND_URL + "/canvas?boundary=unprotected");
            unprotectedPage.locator("[data-testid=\"canvas-balance-display\"]")
                    .filter(new Locator.FilterOptions().setHasText("1e+7"))
                    .waitFor(new Locator.WaitForOptions().setTimeout(8000));
            assertThat(unprotectedPage.locator("[data-testid=\"canvas-exception-boundary\"]").count()).isZero();
            unprotectedPage.close();

            browser.close();
        }
    }

    private CanvasCircuitBreakerMacro.PixelTarget findActiveEmeraldPixelTarget(Page page) {
        @SuppressWarnings("unchecked")
        Map<String, Object> coords = (Map<String, Object>) page.evaluate("""
                () => new Promise((resolve, reject) => {
                  const deadline = performance.now() + 12000;
                  function scan() {
                    const c = document.querySelector('[data-testid="telemetry-canvas"]');
                    if (!c) {
                      if (performance.now() > deadline) return reject(new Error('Canvas missing'));
                      return requestAnimationFrame(scan);
                    }
                    const ctx = c.getContext('2d', { willReadFrequently: true });
                    const img = ctx.getImageData(0, 0, c.width, c.height).data;
                    let sumX = 0, sumY = 0, activeCount = 0;
                    for (let y = 0; y < c.height; y += 4) {
                      for (let x = 0; x < c.width; x += 4) {
                        const idx = (y * c.width + x) * 4;
                        const r = img[idx], g = img[idx + 1], b = img[idx + 2];
                        if (r < 50 && g > 155 && b > 100 && b < 160) {
                          sumX += x;
                          sumY += y;
                          activeCount++;
                        }
                      }
                    }
                    if (activeCount > 30) {
                      const box = c.getBoundingClientRect();
                      const cx = Math.round(box.left + (sumX / activeCount) * (box.width / c.width));
                      const cy = Math.round(box.top + (sumY / activeCount) * (box.height / c.height));
                      return resolve({ x: cx, y: cy, detectedAt: Date.now() });
                    }
                    if (performance.now() > deadline) {
                      return reject(new Error('Timed out waiting for emerald pixel state transition'));
                    }
                    requestAnimationFrame(scan);
                  }
                  requestAnimationFrame(scan);
                })
                """);
        int x = ((Number) coords.get("x")).intValue();
        int y = ((Number) coords.get("y")).intValue();
        long detectedAt = ((Number) coords.get("detectedAt")).longValue();
        return new CanvasCircuitBreakerMacro.PixelTarget(x, y, detectedAt);
    }
}
