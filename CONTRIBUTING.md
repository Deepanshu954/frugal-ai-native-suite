# Contributing

## Development Setup
1. Prerequisites: Java 21+ (tested on OpenJDK 27), Maven 3.9+, Node.js 20+, Google Chrome (for Playwright CDP runs).
2. Start backend: `cd backend && mvn spring-boot:run`
3. Start frontend: `cd frontend && npm install && npm run dev`
4. Run full Java Playwright + RestAssured E2E automation suite (with servers running): `cd automation-java && mvn test`

## Commit Convention
- `feat: ...` — new capability or endpoint
- `fix: ...` — bug fix or test stabilization
- `docs: ...` — documentation updates
- `test: ...` — unit, integration, or E2E verification

## Pre-PR Verification
```bash
cd backend && mvn test
cd ../frontend && npm run build && npm run lint && npm test
```
