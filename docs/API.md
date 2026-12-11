# API & WebSocket Reference

## Base URLs
- REST API: `http://localhost:8080/api/v1`
- WebSocket Stream: `ws://localhost:8080/ws/canvas-stream`
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Actuator Health: `http://localhost:8080/actuator/health`

## Q1 Canvas Stream & Telemetry

| Method / Protocol | Path | Purpose | Status |
|---|---|---|---|
| `WS` | `/ws/canvas-stream` | Broadcasts `LOADING` (`#64748b`) & `ACTIVE` (`#10b981`) canvas frames | `101` |
| `GET` | `/api/v1/canvas/state` | Latest frame snapshot | `200 OK` |
| `POST` | `/api/v1/canvas/corrupt?balanceDisplay=1e+7` | Broadcasts deliberate scientific-notation corruption frame | `200 OK` |
| `POST` | `/api/v1/canvas/interactions` | Persists completed `Hover -> Drag -> Click` interaction | `201 Created` |
| `GET` | `/api/v1/canvas/interactions` | Lists recent interaction telemetry rows | `200 OK` |

## Q2 Cryptographic Nonce & Replay Gateway

| Method | Path | Purpose | Status |
|---|---|---|---|
| `POST` | `/api/v1/transactions` | Creates transaction & issues `X-Transaction-Id`, `X-Challenge-Nonce`, `X-Server-Timestamp-Micros`, `X-Crypto-Salt` headers | `201 Created` |
| `PUT` | `/api/v1/transactions/{id}` | Verifies `X-Frugal-Mac` (`HMAC-SHA512(rawBody + ":" + timestamp + ":" + salt)`), single-use nonce, and replay cache | `200 OK` / `409 Conflict` / `422` |
| `PUT` | `/api/v1/vulnerable-transactions/{id}` | Intentionally unguarded endpoint simulating missing replay validation for negative testing | `200 OK` |
| `GET` | `/api/v1/transactions/audit` | Lists masked HMAC replay audit trail | `200 OK` |

## Error Format (RFC 7807 `ProblemDetail`)
```json
{
  "type": "https://frugal-testbed.local/errors/replay_attack_detected",
  "title": "Conflict",
  "status": 409,
  "detail": "Replay attack detected: challenge nonce or X-Frugal-Mac already consumed",
  "errorCode": "REPLAY_ATTACK_DETECTED",
  "timestamp": "2026-12-11T10:00:00Z",
  "traceId": "..."
}
```
