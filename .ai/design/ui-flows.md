# UI Flows & Routes

1. **`/` (Command Center Dashboard)**
   - Overview cards for Q1 Canvas Stream (`ws://.../ws/canvas-stream`), Q2 Cryptographic Replay Gateway (`/api/v1/transactions`), Q3 Sealed Shadow DOM & Accessibility Tree, and Backend Actuator health badge.
2. **`/canvas` (Q1 Dynamic HTML5 Canvas Terminal)**
   - Connects via WebSocket, renders canvas state transitions (Slate `#64748b` loading -> Emerald `#10b981` active target box at `(targetX, targetY)`), handles `Hover -> Drag 15px X -> Click` chained sequence, and validates numeric balance strings (`^\\d+(\\.\\d{1,2})?$`) — throwing into a structured React `CanvasErrorBoundary` on scientific notation (`1e+7`) or malformed floats unless `?boundary=unprotected`.
3. **`/replay` (Q2 Replay & Nonce Audit Console)**
   - Live polling/refresh of recent `POST` challenges, HMAC-SHA512 `PUT` completions, and `409 Conflict` replay blocks from `/api/v1/transactions/audit`.
4. **`/shadow` (Q3 Closed-Boundary Shadow DOM & Accessibility Playground)**
   - Custom elements `<enterprise-portal>` -> `#shadow-root (open)` -> `<payment-terminal class="obfuscated_<rand>">` -> `#shadow-root (closed)` -> `<security-sandbox>` -> `#shadow-root (open)` -> `<button class="trigger-finalize" data-qa-state="unlocked-token">` + `aria-live="polite"` status banner. Regenerates randomized obfuscated class suffix on every reload.
