# Changelog

## [1.0.0] - 2026-12-11
### Added
- **Java Spring Boot 3.5 Backend (`backend/`)**:
  - Q1 HTML5 Canvas WebSocket streaming engine (`/ws/canvas-stream`, `/api/v1/canvas/*`)
  - Q2 Cryptographic Nonce, HMAC-SHA512 (`X-Frugal-Mac`), and stateful replay protection (`/api/v1/transactions/*`, plus `/api/v1/vulnerable-transactions/*` negative test fixture)
  - Centralized `@RestControllerAdvice` emitting RFC 7807 `ProblemDetail` with `traceId`, Actuator health/metrics, OpenAPI docs, Flyway migrations, and Resilience4j rate limiting
- **React 19 + TypeScript + Vite Workbench (`frontend/`)**:
  - Lazy-loaded routes with `manualChunks` splitting (`/` Dashboard, `/canvas` Q1 Terminal with `CanvasErrorBoundary`, `/replay` Q2 Audit Monitor, `/shadow` Q3 Open/Closed Shadow DOM Playground)
- **Java Playwright + RestAssured Automation Suite (`automation-java/`)**:
  - `Q1CanvasRaceAutomationTest`, `Q2CryptographicReplayTest`, `Q3ShadowDomAccessibilityTest`
- **Deliverables (`deliverables/`)**:
  - Complete Section 0/A/B evaluation writeup (`deliverables/submission.md`), word-limit validator, and ReportLab PDF compiler (`deliverables/build_submission_pdf.py`)
