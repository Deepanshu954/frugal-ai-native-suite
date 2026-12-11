# Project Conventions (Golden File)

## 1. Java Backend (`backend/`)
- **Package Structure**: `com.frugal.testbed.modules.{feature}.{controller,service,repository,domain,dto}`
- **Java Discipline**: Java 21 target (`<maven.compiler.release>21</maven.compiler.release>`), constructor DI only (no `@Autowired` fields, no Lombok), immutable `record` DTOs, `sealed` domain outcomes where closed, `Optional` return-only.
- **DTO Naming**: `Create{Entity}Request`, `Update{Entity}Request`, `{Entity}Response`.
- **Error Format**: RFC 7807 `ProblemDetail` via `@RestControllerAdvice` extending `ResponseEntityExceptionHandler` with `traceId` & `errorCode`.
- **Database**: Flyway migrations in `src/main/resources/db/migration/V{N}__{desc}.sql`, `snake_case` tables/columns.

## 2. React + TypeScript Frontend (`frontend/`)
- **Folder Structure**: `src/features/{feature}/{components,hooks,api,types}` + `src/components/ui/`
- **Strict TypeScript**: `strict: true`, explicit `[Name]Props` interfaces, composition over boolean flags.
- **Performance**: `React.lazy` + `Suspense` route code-splitting, Vite `manualChunks`, zero CLS skeletons, 95+ Lighthouse target.

## 3. Java Automation (`automation-java/`)
- **JUnit 5 + AssertJ + Playwright Java + RestAssured**
- Zero static `Thread.sleep` waits for Q1 UI state polling (use `requestAnimationFrame` pixel evaluation and condition observers).
