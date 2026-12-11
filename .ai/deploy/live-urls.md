# Deployed Local Stack Endpoints (Docker Compose)

> **Deployment Runtime:** Docker Compose v2 (`compose.yaml`) — running & healthy
> **Deployment Date:** 2026-12-11

## Running Containers

| Service | Image | Container User | Host Port | Container Port | Health Status |
|---|---|---|---|---|---|
| `frontend` | `frugle-frontend:latest` (`nginxinc/nginx-unprivileged:1.27-alpine`) | `uid=101(nginx)` | `3000` | `8080` | `healthy` |
| `backend` | `frugle-backend:latest` (`eclipse-temurin:21-jre-alpine`) | `uid=1001(spring)` | `8080` | `8080` | `healthy` |

## Live Service URLs

| Endpoint | Purpose |
|---|---|
| `http://localhost:3000/` | React Workbench Command Center (Nginx SPA proxy) |
| `http://localhost:3000/canvas` | Q1 Live HTML5 Canvas Terminal (`ws://localhost:3000/ws/canvas-stream` proxied to backend) |
| `http://localhost:3000/replay` | Q2 Cryptographic Replay Gateway Monitor (`/api/v1/transactions/*`) |
| `http://localhost:3000/shadow` | Q3 Multi-Layer Closed Shadow DOM Playground |
| `http://localhost:8080/actuator/health` | Spring Boot Liveness & Readiness (`{"status":"UP","groups":["liveness","readiness"]}`) |
| `http://localhost:8080/swagger-ui.html` | Interactive OpenAPI 3.1 Swagger UI |
| `http://localhost:8080/v3/api-docs` | Machine-readable OpenAPI JSON specification |

## Management Commands

```bash
# View container status & logs
docker compose ps
docker compose logs -f

# Run full E2E Playwright & RestAssured suite against the deployed stack
cd automation-java
mvn test -Dbackend.url=http://localhost:8080 -Dfrontend.url=http://localhost:3000

# Stop containers (preserves backend_data H2 volume)
docker compose down
```
