# syntax=docker/dockerfile:1

FROM maven:3.9.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

COPY pom.xml ./
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -Djava.net.preferIPv4Stack=true -DincludeScope=runtime dependency:resolve

COPY src ./src
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -Djava.net.preferIPv4Stack=true -Dmaven.test.skip=true clean package && \
    java -Djarmode=layertools -jar target/frugal-testbed-backend-1.0.0.jar extract

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S -g 1001 spring && \
    adduser -S -u 1001 -G spring spring && \
    mkdir -p /app/data && \
    chown -R spring:spring /app

COPY --from=builder --chown=1001:1001 /app/dependencies/ ./
COPY --from=builder --chown=1001:1001 /app/spring-boot-loader/ ./
COPY --from=builder --chown=1001:1001 /app/snapshot-dependencies/ ./
COPY --from=builder --chown=1001:1001 /app/application/ ./

USER spring:spring
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=6 \
  CMD wget -q --spider http://127.0.0.1:8080/actuator/health/readiness || exit 1

ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
