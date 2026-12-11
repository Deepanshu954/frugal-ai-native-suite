# System Architecture

## System Topology

```mermaid
flowchart TD
    Auto[Java Automation Suite: Playwright + RestAssured] -->|CDP + WebSocket Proxy| UI[React + Vite SPA :5173]
    Auto -->|HTTP POST/PUT + X-Frugal-Mac| API[Spring Boot Backend :8080]
    UI -->|ws://localhost:8080/ws/canvas-stream| WS[Canvas WebSocket Handler]
    UI -->|REST /api/v1/*| API
    API -->|Flyway + JPA| DB[(H2 File/Mem DB)]
    API -->|Nonces & Replay Guard| Store[Concurrent Nonce & Replay Registry]
    API -->|Metrics & Health| Act[Actuator /metrics & /health]
```

## Module Layout

### Backend (`backend/src/main/java/com/frugal/testbed/`)
- `modules/common/` — `BaseEntity`, `GlobalExceptionHandler` (`@RestControllerAdvice` RFC 7807 `ProblemDetail` + `traceId`), `CorsConfig`, `CorrelationIdFilter`, `OpenApiConfig`
- `modules/canvas/` — WebSocket config & `CanvasStreamHandler` (`ws://.../ws/canvas-stream`), frame sequence emitter (`LOADING` -> `ACTIVE`), boundary-corruption simulator & state endpoint
- `modules/replay/` — `TransactionEntity`, `TransactionRepository`, `HmacSignerService` (`HMAC-SHA512`), `ReplayGuardService` (single-use challenge nonce + signature replay detection), `TransactionController` (`/api/v1/transactions` + `/api/v1/vulnerable-transactions` negative test fixture)

### Frontend (`frontend/src/`)
- `features/dashboard/` — Command center overview & live health/metrics status
- `features/canvas/` — Q1 HTML5 `<canvas>` WebSocket streaming terminal, pixel-state renderer, `Hover -> Drag 15px -> Click` gesture handler, and React `CanvasErrorBoundary` + numeric invariant validator (`1e+7` rejection vs unprotected bypass toggle)
- `features/replay/` — Q2 Cryptographic Nonce, HMAC-SHA512 & Replay Attack live monitor
- `features/shadow/` — Q3 Sealed Closed-Boundary Shadow DOM `<enterprise-portal>` -> open -> `<payment-terminal class="obfuscated_...">` -> closed -> `<security-sandbox>` -> open -> `<button class="trigger-finalize">` + `aria-live` accessibility region

### Java Automation (`automation-java/src/test/java/com/frugal/automation/`)
- `q1/Q1CanvasRaceAutomationTest.java` — CDP/WS Fibonacci delay injection (`1000ms * fib(n)` capped at `8000ms`), `requestAnimationFrame` pixel-color polling engine, `30–100ms` chained `Hover -> Drag 15px -> Click` with `CanvasCircuitBreakerMacro`, and `1e+7` boundary check
- `q2/Q2CryptographicReplayTest.java` — RestAssured `POST` -> extract ID/nonce/timestamp -> `PUT` (`X-Frugal-Mac` HMAC-SHA512) -> `<=150ms` replay -> `409 Conflict` assert + high-risk vulnerability alert assertion
- `q3/Q3ShadowDomAccessibilityTest.java` — Nested open/closed Shadow DOM piercer across regenerating obfuscated classes + CDP `Accessibility.getFullAXTree` pathfinder + CoT prompt verification
