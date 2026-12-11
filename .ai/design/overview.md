# Project Overview — Frugal AI-Native Engineering Suite

- **Name**: `frugal-ai-native-suite`
- **Purpose**: Complete end-to-end Java + React/TypeScript engineering testbed, Java Playwright/RestAssured automation suite, and consolidated Section 0/A/B evaluation deliverable pack for Assignment 5 (AI-Native Software Engineer Intern).
- **Target Stack** (aligned with user selection: lightweight local Java + React/Vite testbed, no Docker containers required):
  - **Backend (`backend/`)**: Java 21 bytecode on JDK 27 + Spring Boot 3.5.x, Spring Web, WebSocket (`ws://`), Spring Data JPA, Flyway + H2 (PostgreSQL-compatible mode), Validation, Resilience4j, Actuator + Micrometer, springdoc-openapi, RFC 7807 `ProblemDetail`.
  - **Frontend (`frontend/`)**: React 19 + TypeScript (`strict: true`) + Vite, Tailwind CSS + shadcn/ui-style primitives, TanStack Query, React Router, `React.lazy` + `manualChunks` (95+ Lighthouse target).
  - **Automation (`automation-java/`)**: Java 21 + Maven + JUnit 5 + Playwright Java (CDP & WebSocket interception, `requestAnimationFrame` pixel polling, circuit-breaker macro, Shadow DOM + AXTree piercing) + RestAssured (`HMAC-SHA512` nonce chaining & `<=150ms` replay detection).
  - **Deliverables (`deliverables/`)**: Markdown answer pack (`<=150` words per Section B answer, 750–1500 word Q21 Topic B article) + ReportLab PDF generator producing `<Name_of_Candidate>_<CollegeName>_<Roll_Number>.pdf`.
