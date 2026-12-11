# Kafka, Resilience4j & Observability Reference

## 1. Spring Kafka Producer + RetryableTopic DLQ

```yaml
spring:
  kafka:
    producer:
      acks: all
      retries: 2147483647
      properties:
        enable.idempotence: true
        max.in.flight.requests.per.connection: 5
        compression.type: lz4
    consumer:
      enable-auto-commit: false
      auto-offset-reset: earliest
      properties:
        partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
        max.poll.interval.ms: 300000
    listener:
      ack-mode: record
```

```java
@RetryableTopic(
    attempts = "4",
    backoff = @Backoff(delay = 1000, multiplier = 2.0, maxDelay = 15000, random = true),
    dltStrategy = DltStrategy.FAIL_ON_ERROR,
    exclude = {DeserializationException.class, IllegalArgumentException.class}
)
@KafkaListener(topics = "orders.created.v1", groupId = "billing-service")
public void onOrderCreated(OrderCreatedEvent event, Acknowledgment ack) {
  if (!dedupService.tryAcquire(event.eventId())) {
    return; // already processed
  }
  billingService.handle(event);
}

@DltHandler
public void onDeadLetter(
    OrderCreatedEvent event,
    @Header(KafkaHeaders.RECEIVED_TOPIC) String topic,
    @Header(KafkaHeaders.EXCEPTION_MESSAGE) String error) {
  log.error("Routed to DLQ topic={} eventId={} reason={}", topic, event.eventId(), error);
  meterRegistry.counter("kafka.dlq.messages", "topic", topic).increment();
}
```

## 2. Resilience4j Configuration

```yaml
resilience4j:
  circuitbreaker:
    circuitBreakerAspectOrder: 2
    instances:
      paymentGateway:
        slidingWindowType: COUNT_BASED
        slidingWindowSize: 20
        minimumNumberOfCalls: 10
        failureRateThreshold: 50
        slowCallDurationThreshold: 2s
        slowCallRateThreshold: 80
        waitDurationInOpenState: 15s
        permittedNumberOfCallsInHalfOpenState: 5
        ignoreExceptions:
          - java.lang.IllegalArgumentException
  retry:
    retryAspectOrder: 1
    instances:
      paymentGateway:
        maxAttempts: 3
        waitDuration: 300ms
        enableExponentialBackoff: true
        exponentialBackoffMultiplier: 2
        enableRandomizedWait: true
        retryExceptions:
          - java.io.IOException
          - java.util.concurrent.TimeoutException
  bulkhead:
    instances:
      paymentGateway:
        maxConcurrentCalls: 25
        maxWaitDuration: 50ms
  timelimiter:
    instances:
      paymentGateway:
        timeoutDuration: 3s
        cancelRunningFuture: true
```

## 3. Actuator + Prometheus + Tracing

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health,info,prometheus,metrics
  endpoint:
    health:
      probes:
        enabled: true
      show-details: when_authorized
  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true
    tags:
      application: ${spring.application.name}
  tracing:
    sampling:
      probability: 1.0 # tune down (e.g. 0.1) under high production QPS

logging:
  pattern:
    level: "%5p [${spring.application.name:},%X{traceId:-},%X{spanId:-}]"
```

## 4. Testcontainers Integration Test Pattern

```java
@SpringBootTest
@Testcontainers
class OrderPipelineIntegrationTest {
  @Container @ServiceConnection
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

  @Container @ServiceConnection
  static KafkaContainer kafka = new KafkaContainer("apache/kafka-native:3.8.0");

  @Container
  static GenericContainer<?> redis = new GenericContainer<>("redis:7.4-alpine").withExposedPorts(6379);

  @DynamicPropertySource
  static void redisProps(DynamicPropertyRegistry r) {
    r.add("spring.data.redis.host", redis::getHost);
    r.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
  }
}
```
