---
name: distributed-java-systems
description: >-
  Production architecture and implementation guide for Java 21+ / Spring Boot
  distributed systems and high-performance React/Vite frontends. Use when
  designing or coding strict Java OOP domain layers, immutable Records/DTOs,
  centralized RFC 7807 @RestControllerAdvice error handling, Apache Kafka
  producers/consumers/DLQ/schemas, Redis cache-aside/negative-caching/stampede
  protection/Lua scripts, Resilience4j fault tolerance, Actuator/Prometheus/Grafana
  observability, Testcontainers TDD, or React/Vite code-splitting for 95+
  Lighthouse scores.
---

# Distributed Java Systems & High-Performance Full-Stack Guide

Enforce clean, resilient, observable, and measurable patterns across Java/Spring Boot backends, distributed messaging/caching infrastructure, and React/TypeScript/Vite frontends.

---

## 1. Strict Java OOP Design & Layered Architecture

### OOP & Language Discipline (Java 21+)
- **Composition over inheritance**: Favor small, focused collaborators injected via constructor injection. Never use `@Autowired` field injection.
- **Immutability by default**: Use Java `record` types for DTOs, commands, events, and value objects; validate invariants in compact constructors (`Objects.requireNonNull`, defensive `List.copyOf`).
- **Sealed hierarchies**: Model closed domain states/outcomes with `sealed interface` + `record` variants and exhaustive `switch` expressions.
- **`Optional` rules**: Use `Optional<T>` strictly as method return types—never as entity fields, DTO fields, or method parameters.
- **Naming conventions**: Package by feature (`com.<org>.<app>.modules.<feature>.{controller,service,repository,domain,dto,messaging,cache}`). Name DTOs `<Action><Entity>Request` / `<Entity>Response` and service methods `VerbNoun`.

### Strict Layer Boundaries (`Controller -> Service -> Repository`)
- **Controller**: HTTP concerns only (routing, `@Valid`, status codes, `Pageable`, OpenAPI annotations). Zero business logic or repository calls.
- **Service**: `@Transactional(readOnly = true)` at class level; `@Transactional(rollbackFor = Exception.class)` on write methods. Never self-invoke `@Transactional`/`@Async` methods (avoids Spring AOP proxy bypass). Keep external HTTP/Kafka I/O out of open DB transactions—use the Outbox pattern or `TransactionSynchronizationManager`.
- **Repository**: Extend `JpaRepository` / `JpaSpecificationExecutor`. Always use `FetchType.LAZY` on associations and `JOIN FETCH` or `@EntityGraph` / DTO projections to prevent N+1 queries. Manage schema strictly via forward-only Flyway migrations.

### Centralized Error Handling (`@RestControllerAdvice`)
- Extend `ResponseEntityExceptionHandler` and emit **RFC 7807 `ProblemDetail`** with a consistent domain exception hierarchy (`DomainException` -> `ResourceNotFoundException` 404, `ConflictException` 409, `RateLimitExceededException` 429).
- Attach `timestamp`, `traceId` / `correlationId` (from MDC), and structured `errors` field-validation map on `MethodArgumentNotValidException`.
- **Never** expose stack traces, SQL states, or internal class names in non-dev responses.

---

## 2. Apache Kafka Patterns

### Idempotent Producers & Transactional Outbox
- Always configure producer safety:
  - `acks=all`, `enable.idempotence=true`, `retries=Integer.MAX_VALUE`, `max.in.flight.requests.per.connection=5`, `compression.type=lz4` (or `zstd`).
- **Dual-write safety**: Never commit a DB transaction and fire `kafkaTemplate.send()` blindly in the same flow. Persist an `outbox_events(id, aggregate_type, aggregate_id, event_type, payload, created_at, published_at)` row inside the same DB transaction and publish asynchronously via CDC (Debezium) or a `SKIP LOCKED` poller.
- Always key messages by `aggregateId` so events for the same entity land on the same partition in order.

### Consumer Groups & Idempotent Processing
- Use `partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor` to avoid stop-the-world rebalances.
- Set `enable.auto.commit=false` with Spring Kafka `AckMode.MANUAL_IMMEDIATE` or container-managed `RECORD`/`BATCH` acks.
- Size `max.poll.records` and `max.poll.interval.ms` conservatively for downstream latency so slow batches do not trigger false rebalance storms.
- **Idempotent consumers**: Kafka guarantees at-least-once delivery. Deduplicate by `(eventId)` using a unique DB constraint (`processed_events`) or atomic Redis `SET dedup:{eventId} 1 NX EX 86400` before applying side effects.

### Dead-Letter Topics (DLQ) & Schema Evolution
- Configure `@RetryableTopic` (or `DefaultErrorHandler` + `DeadLetterPublishingRecoverer`) with exponential backoff + jitter:
  - Separate **transient errors** (network/5xx timeouts -> retry 3–5x) from **poison pills** (`DeserializationException`, `MessageConversionException`, validation errors -> route directly to `<topic>.dlq` via `exclude`).
  - Preserve `kafka_dlt-original-topic`, `kafka_dlt-original-partition`, `kafka_dlt-original-offset`, `kafka_dlt-exception-message`, and `traceId` headers; expose a controlled DLQ inspection & replay runbook.
- **Schema evolution**: Enforce Confluent Schema Registry (Avro/Protobuf/JSON Schema) with `BACKWARD_TRANSITIVE` compatibility. Only add optional fields with defaults; never rename/remove required fields or alter field types in-place.

See [references/kafka-resilience-observability.md](references/kafka-resilience-observability.md) for drop-in Spring Kafka + DLQ + Resilience4j configurations.

---

## 3. Redis Patterns

Follow colon-separated namespaced keys (`<app>:<env>:<entity>:<id>`), always set TTLs with ±10–15% random jitter to prevent synchronized expiry, and never run `KEYS *` or unbounded `SMEMBERS`/`HGETALL` in production.

1. **Cache-Aside**:
   - Read: `GET` -> hit returns immediately -> miss loads DB -> `SET key json EX (ttl + jitter)`.
   - Write: Update DB, then evict/update Redis inside `TransactionSynchronization.afterCommit()` so rolled-back transactions never leave stale cache entries.
2. **Negative Caching (Anti-Penetration)**:
   - On DB miss for non-existent IDs, cache a lightweight sentinel (`"__NULL__"`) with a short TTL (`30s–120s`), optionally fronted by a Bloom filter (`BF.EXISTS`) for high-volume miss traffic.
3. **Cache Stampede / Dog-Pile Protection**:
   - Guard hot missing keys with a short-TTL distributed mutex (`SET lock:{key} {token} NX PX 3000`) + brief jittered backoff retry, or use probabilistic early refresh (XFetch) / logical soft-TTL background refresh.
4. **Atomic Lua Scripts (`DefaultRedisScript` / `EVALSHA`)**:
   - Use Lua whenever read-check-mutate must be atomic across keys in the same hash slot (`{userId}` hash tag in Cluster):
     - **Token Bucket Rate Limiter**: Store `tokens` and `last_refill_ms` in a Hash, refill elapsed tokens atomically, consume if `>= 1`, set TTL, return `{allowed, remaining, reset_ms}`.
     - **Safe Distributed Lock Release**: Delete lock only if `GET KEYS[1] == ARGV[1]` so an expired lock owner never deletes another worker's lock.

See [references/redis-lua-scripts.md](references/redis-lua-scripts.md) for production Lua scripts and Spring `RedisTemplate` helpers.

---

## 4. Resilience4j Fault Tolerance

Apply Resilience4j on every external HTTP, gRPC, database, or broker boundary:
- **Aspect ordering**: Set explicit aspect order so **`Retry` wraps `CircuitBreaker`** (or `Bulkhead -> TimeLimiter -> RateLimiter -> CircuitBreaker -> Retry` depending on whether retries should count per-attempt or short-circuit immediately when the circuit opens). Ensure `circuitBreakerAspectOrder` > `retryAspectOrder` (higher order value = outer in Spring AOP) when you want `CircuitBreaker` to short-circuit retries, OR put `Retry` outer with `waitDuration` > `waitDurationInOpenState`. Never let blind retries amplify an outage!
- **Circuit Breaker**: Use `COUNT_BASED` (e.g. `slidingWindowSize: 20`, `minimumNumberOfCalls: 10`, `failureRateThreshold: 50`, `slowCallDurationThreshold: 2s`, `slowCallRateThreshold: 80`, `waitDurationInOpenState: 15s`, `permittedNumberOfCallsInHalfOpenState: 5`). Exclude 4xx domain/client errors via `ignoreExceptions`.
- **Retries**: Enable exponential backoff + randomized jitter (`enableExponentialBackoff: true`, `enableRandomizedWait: true`) ONLY for idempotent operations or requests carrying an `Idempotency-Key`.
- **Bulkheads & Timeouts**: Pair `SemaphoreBulkhead` (non-blocking/fast calls) or `ThreadPoolBulkhead` (blocking downstream calls) with `TimeLimiter` AND underlying socket `connectTimeout` + `readTimeout` on `RestClient`/`WebClient` so threads never hang forever.
- **Fallbacks**: Degrade gracefully (stale cache, cached defaults, deferred queue) and ALWAYS emit a Micrometer fallback counter.

---

## 5. Observability, Testing & Frontend Performance

### Spring Boot Actuator + Prometheus + Grafana
- Expose `/actuator/health/liveness`, `/actuator/health/readiness` publicly for orchestrator probes; restrict `/actuator/prometheus`, `/actuator/metrics`, and `/actuator/info` to internal scrape networks or `ADMIN`.
- Enable HTTP/client histograms (`management.metrics.distribution.percentiles-histogram.http.server.requests=true`) and OpenTelemetry/Micrometer tracing (`traceId`/`spanId` in structured JSON logs).
- Track the **4 Golden Signals + Infrastructure Saturation** in Grafana:
  - HTTP RED (`http_server_requests_seconds` rate, 5xx ratio, p50/p95/p99),
  - JVM (`jvm_gc_pause_seconds`, `jvm_memory_used_bytes`, `jvm_threads_live_threads`),
  - HikariCP (`hikaricp_connections_active`, `hikaricp_connections_pending`),
  - Kafka (`kafka_consumer_fetch_manager_records_lag_max`, DLQ count),
  - Redis (`cache_gets_total{result="hit|miss"}`, `redis_latency`),
  - Resilience4j (`resilience4j_circuitbreaker_state`, `resilience4j_circuitbreaker_calls_seconds`).

### TDD with JUnit 5 + Mockito + Testcontainers
Follow `Red -> Green -> Refactor` before marking any feature complete:
1. **Unit tests**: JUnit 5 + Mockito + AssertJ (`@ExtendWith(MockitoExtension.class)`) for fast domain/service verification.
2. **Slice tests**: `@WebMvcTest` (validation, RFC 7807 errors, security) and `@DataJpaTest` (custom queries).
3. **Real infra integration tests**: `@SpringBootTest` + `@Testcontainers` + `@ServiceConnection` with real `PostgreSQLContainer`, `KafkaContainer`, and Redis container (`GenericContainer`). Never substitute H2 for PostgreSQL-specific SQL, locks, or migrations.

### React + Vite + TypeScript Performance (95+ Lighthouse Target)
- **Route & heavy component code-splitting**: Wrap routes and heavy modules (charts, editors, modals) in `React.lazy(() => import(...))` + `<Suspense fallback={<Skeleton />}>`.
- **Vite bundle chunking**: Configure `build.rollupOptions.output.manualChunks` in `vite.config.ts` to split `react-vendor`, `ui-vendor`, `query-vendor`, and heavy visualization libs; audit with `rollup-plugin-visualizer`.
- **Zero request waterfalls**: Prefetch or run independent queries in parallel via TanStack Query (`useQueries` / router `loader` prefetch); avoid fetch-on-render chains inside deeply nested `useEffect`s.
- **Core Web Vitals**:
  - **LCP (< 2.5s)**: Preload hero image/critical font, use AVIF/WebP with `fetchpriority="high"` on hero and `loading="lazy"` below fold.
  - **CLS (< 0.1)**: Explicit `width`/`height` or `aspect-ratio` on media/skeletons; `font-display: swap` with metric-matched fallback font.
  - **INP (< 200ms)**: Keep client bundle lean, memoize expensive derived lists only where profiling shows pressure, virtualize large tables/lists (`@tanstack/react-virtual`).
- **Verification**: Run `npm run build` and audit with Lighthouse CI / Chrome DevTools (`Performance >= 95`, `Accessibility >= 95`, `Best Practices >= 95`, `SEO >= 90`).
