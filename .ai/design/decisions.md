# Architectural Decisions Log

| ID | Decision | Rationale |
|---|---|---|
| ADR-001 | Lightweight standalone Java 21 Spring Boot 3.5 + React/Vite testbed without Kafka/Prometheus containers | User explicitly selected lightweight local Java + React/Vite testbed (Docker Desktop currently stopped). |
| ADR-002 | Pure Java 21 records & constructor injection (no Lombok) | Host JDK is OpenJDK 27 (`temurin-27`); avoiding Lombok prevents JDK internal annotation-processor breakage. |
| ADR-003 | H2 in PostgreSQL compatibility mode + Flyway migrations + ConcurrentHashMap nonce guard | Runs locally with zero container dependencies while keeping production-grade Flyway SQL and atomic replay checks. |
| ADR-004 | Dedicated `/api/v1/vulnerable-transactions/{id}` test fixture alongside hardened `/api/v1/transactions/{id}` | Enables Q2 RestAssured suite to verify BOTH 409 Conflict replay rejection AND high-risk vulnerability alerting on 200 OK replay. |
| ADR-005 | Q1 Canvas WebSocket supports both protected React ErrorBoundary validation and `?boundary=unprotected` mode | Enables testing structured exception boundary catching `1e+7` state corruption deterministically. |
| ADR-006 | Q21 Technical Article Topic B (Zero-Trust MCP Sandboxes) & balanced Behavioral choices (A:i, B:i, C:ii, D:i) | Per user selection in Phase 1 clarification. |
