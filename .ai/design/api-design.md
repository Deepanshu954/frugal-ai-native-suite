# API & WebSocket Contract Design

## 1. Q1 WebSocket Stream (`ws://localhost:8080/ws/canvas-stream`)
- **Initial/Cycle Frames** (JSON text or binary-encoded UTF-8 frames):
  ```json
  {
    "seq": 1,
    "phase": "LOADING | ACTIVE",
    "balanceDisplay": "12500.50",
    "targetX": 240,
    "targetY": 160,
    "targetColor": "#10b981",
    "serverEpochMicros": 1733900000000000
  }
  ```
- **HTTP Control Endpoints**:
  - `GET /api/v1/canvas/state` -> current stream snapshot (`200 OK`)
  - `POST /api/v1/canvas/interactions` -> records completed `Hover -> Drag -> Click` telemetry (`201 Created`)

## 2. Q2 Cryptographic Nonce & Replay Gateway (`/api/v1/transactions`)
- **`POST /api/v1/transactions`** (Auth: open sandbox):
  - Request `CreateTransactionRequest(BigDecimal amount, String currency, String description)`
  - Response `201 Created`:
    - Header: `X-Transaction-Id: <uuid>`
    - Header: `X-Challenge-Nonce: <hex>`
    - Header: `X-Server-Timestamp-Micros: <micros>`
    - Body: `TransactionChallengeResponse(UUID id, String status, String challengeNonce, long serverTimestampMicros, String salt)`
- **`PUT /api/v1/transactions/{id}`**:
  - Required Headers:
    - `X-Frugal-Mac`: `HMAC-SHA512` hex/base64 over `rawBody + microsecondTimestamp + salt` (using shared/challenge-derived HMAC secret)
    - `X-Frugal-Timestamp`: microsecond timestamp string used in HMAC
    - `X-Challenge-Nonce`: challenge nonce from `POST`
  - Responses:
    - `200 OK` -> `TransactionUpdatedResponse` (consumes nonce & records signature)
    - `409 Conflict` -> RFC 7807 `ProblemDetail` (`"Replay attempt rejected: challenge nonce or signature already consumed"`)
    - `422 Unprocessable Entity` -> RFC 7807 `ProblemDetail` (`"Invalid or expired HMAC-SHA512 signature"`)
- **`PUT /api/v1/vulnerable-transactions/{id}`** (Simulated unpatched node for automated vulnerability alert verification):
  - Intentionally skips replay check and returns `200 OK` on duplicate payload so Q2 automation verifies its `HIGH-RISK DATA-MUTATION VULNERABILITY ALERT` assertion path.
- **`GET /api/v1/transactions/audit`** -> recent audit trail for the frontend Replay Monitor (`200 OK`).

## 3. Actuator & OpenAPI
- `GET /actuator/health`, `GET /actuator/metrics`
- `GET /swagger-ui.html`, `GET /v3/api-docs`
