# Frugal Testing & BuildNexTech — AI-Native Engineering Suite

Complete Java 21 / Spring Boot 3.5 backend testbed, React 19 + TypeScript + Vite workbench, Java Playwright + RestAssured automation suite, and consolidated Section 0/A/B evaluation deliverable pack.

## System Architecture

```mermaid
flowchart TD
    Auto[Java Automation Suite: Playwright + RestAssured] -->|WebSocket Route + CDP AXTree| UI[React + Vite SPA :5173]
    Auto -->|HTTP POST/PUT + X-Frugal-Mac| API[Spring Boot Backend :8080]
    UI -->|ws://localhost:8080/ws/canvas-stream| WS[Canvas WebSocket Handler]
    UI -->|REST /api/v1/*| API
    API -->|Flyway + JPA| DB[(H2 PostgreSQL-Mode DB)]
    API -->|Health & Metrics| Act[Actuator /actuator/health]
```

## Tech Stack

| Component | Technology |
|---|---|
| Backend | Java 21 target (tested on OpenJDK 27), Spring Boot 3.5.0, Spring WebSocket, Spring Data JPA, Flyway, H2 (`MODE=PostgreSQL`), Resilience4j, springdoc-openapi, Actuator |
| Frontend | React 19, TypeScript (`strict: true`), Vite, Tailwind CSS, TanStack Query, React Router (`React.lazy` + `manualChunks`), Vitest, React Testing Library |
| Automation | Java 21, JUnit 5, AssertJ, Playwright Java 1.51.0 (CDP + WebSocketRoute + Chrome), RestAssured 5.5.1 (`HMAC-SHA512`) |
| Deliverables | Markdown (`deliverables/submission.md`) + Python ReportLab PDF compiler (`deliverables/build_submission_pdf.py`) |

## Quick Start

### 1. Deploy Full Stack via Docker Compose (Recommended)
```bash
docker compose up --build -d
docker compose ps
```
- **Frontend Workbench (Nginx + SPA + WS/API Proxy):** `http://localhost:3000/` (`/canvas`, `/replay`, `/shadow`)
- **Backend Direct API:** `http://localhost:8080/swagger-ui.html` & `http://localhost:8080/actuator/health`

### 2. Or Run Locally in Dev Mode
```bash
# Terminal 1: Java Spring Boot Backend (:8080)
cd backend && mvn spring-boot:run

# Terminal 2: React + Vite Frontend (:5173)
cd frontend && npm install && npm run dev
```

### 3. Run All Test Suites
```bash
# Backend unit & integration tests (10 tests + JaCoCo coverage report)
cd backend && mvn clean test

# Frontend build, lint & unit tests with coverage (6 files, 12 tests)
cd frontend && npm run build && npm run lint && npm run test:coverage

# Java Playwright & RestAssured E2E automation (6 tests; targets Docker :3000 or Vite :5173)
cd automation-java && mvn test -Dbackend.url=http://localhost:8080 -Dfrontend.url=http://localhost:3000
```

## Generating Your Final Submission PDF

1. Open [deliverables/submission.md](deliverables/submission.md) and fill in the remaining `[PROVIDE_RECEIVED_STIPEND_AND_CTC_DETAILS_HERE]`, Google Drive links (Q1/Q2/Q3 walkthrough videos, Q23 Video CV, Resume PDF link), and Q22 social proof screenshots (name, college, roll number `E23CSEU1617`, portfolio links, and GitHub URL `https://github.com/Deepanshu954/frugal-ai-native-suite` are pre-filled).
2. Run the PDF compiler (automatically validates Q4–Q20 `<= 150` words and Q21 `750–1500` words):
```bash
python3 deliverables/build_submission_pdf.py \
  --input deliverables/submission.md \
  --output deliverables/DeepanshuChauhan_BennettUniversity_E23CSEU1617.pdf
```

## Documentation & Design Artifacts
- [docs/API.md](docs/API.md) — REST, WebSocket, and RFC 7807 `ProblemDetail` API reference
- [CONTRIBUTING.md](CONTRIBUTING.md) & [CHANGELOG.md](CHANGELOG.md)
- [.ai/design/](.ai/design/) — Architecture, ERD, API contracts, conventions, and task checklists
- [LICENSE](LICENSE) — MIT License
