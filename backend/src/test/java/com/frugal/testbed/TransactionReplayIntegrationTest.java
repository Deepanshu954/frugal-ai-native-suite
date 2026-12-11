package com.frugal.testbed;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.frugal.testbed.modules.replay.ReplayDtos.CreateTransactionRequest;
import com.frugal.testbed.modules.replay.ReplayDtos.ReplayAuditEventResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.TransactionChallengeResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.TransactionResponse;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class TransactionReplayIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Value("${frugal.security.hmac-secret}")
    private String hmacSecret;

    @Test
    void replayGuardEnforcesSingleUseNonceRejectsTamperedMacAndAuditsVulnerableFixture() throws Exception {
        // 1. Initiate transaction challenge and inspect headers + body
        ResponseEntity<TransactionChallengeResponse> postResponse = restTemplate.postForEntity(
                "/api/v1/transactions",
                new CreateTransactionRequest(new BigDecimal("1250.00"), "USD", "Initial settlement"),
                TransactionChallengeResponse.class);

        assertThat(postResponse.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        TransactionChallengeResponse challenge = postResponse.getBody();
        assertThat(challenge).isNotNull();
        assertThat(challenge.status()).isEqualTo("PENDING");

        HttpHeaders postHeaders = postResponse.getHeaders();
        String txId = postHeaders.getFirst("X-Transaction-Id");
        String nonce = postHeaders.getFirst("X-Challenge-Nonce");
        String tsMicros = postHeaders.getFirst("X-Server-Timestamp-Micros");
        String salt = postHeaders.getFirst("X-Crypto-Salt");

        assertThat(txId).isEqualTo(challenge.id().toString());
        assertThat(nonce).isNotBlank().isEqualTo(challenge.challengeNonce());
        assertThat(tsMicros).isEqualTo(String.valueOf(challenge.serverTimestampMicros()));
        assertThat(salt).isNotBlank().isEqualTo(challenge.salt());
        assertThat(postHeaders.getFirst("X-Correlation-Id")).isNotBlank();

        // 2. Valid HMAC-SHA512 signed PUT succeeds with 200 OK
        String rawUpdateBody = "{\"amount\":1375.50,\"currency\":\"USD\",\"description\":\"Authorized capture\"}";
        String validMac = computeHmacSha512(rawUpdateBody, tsMicros, salt);

        HttpHeaders putHeaders = buildSignedHeaders(validMac, tsMicros, nonce, "corr-valid-put");
        ResponseEntity<TransactionResponse> validPut = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, putHeaders),
                TransactionResponse.class,
                txId);

        assertThat(validPut.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(validPut.getBody()).isNotNull();
        assertThat(validPut.getBody().status()).isEqualTo("COMMITTED");
        assertThat(validPut.getBody().nonceConsumed()).isTrue();
        assertThat(validPut.getBody().amount()).isEqualByComparingTo("1375.50");
        assertThat(validPut.getBody().description()).isEqualTo("Authorized capture");

        // 3. Immediate duplicate PUT replay within 150ms returns 409 Conflict RFC 7807 ProblemDetail
        HttpHeaders replayHeaders = buildSignedHeaders(validMac, tsMicros, nonce, "corr-replay-409");
        long replayStartNs = System.nanoTime();
        ResponseEntity<JsonNode> replayResponse = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, replayHeaders),
                JsonNode.class,
                txId);
        long replayElapsedMs = (System.nanoTime() - replayStartNs) / 1_000_000L;

        assertThat(replayElapsedMs).isLessThanOrEqualTo(150L);
        assertThat(replayResponse.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(replayResponse.getHeaders().getContentType()).isNotNull();
        assertThat(replayResponse.getHeaders().getContentType().toString())
                .contains("application/problem+json");
        JsonNode replayProblem = replayResponse.getBody();
        assertThat(replayProblem).isNotNull();
        assertThat(replayProblem.path("status").asInt()).isEqualTo(409);
        assertThat(replayProblem.path("errorCode").asText()).isEqualTo("REPLAY_ATTACK_DETECTED");
        assertThat(replayProblem.path("title").asText()).isEqualTo("Conflict");
        assertThat(replayProblem.path("detail").asText()).contains("Replay attack detected");
        assertThat(replayProblem.path("traceId").asText()).isEqualTo("corr-replay-409");
        assertThat(replayProblem.path("timestamp").asText()).isNotBlank();

        // 4. Fresh challenge with tampered MAC returns 422 Unprocessable Entity ProblemDetail
        TransactionChallengeResponse tamperedChallenge = initiateFresh("500.00", "EUR", "Tamper check");
        String tamperedMac = "0".repeat(128);
        String freshTs = String.valueOf(tamperedChallenge.serverTimestampMicros());
        ResponseEntity<JsonNode> tamperedResponse = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, buildSignedHeaders(
                        tamperedMac, freshTs, tamperedChallenge.challengeNonce(), "corr-tampered-422")),
                JsonNode.class,
                tamperedChallenge.id());

        assertThat(tamperedResponse.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        JsonNode tamperedProblem = tamperedResponse.getBody();
        assertThat(tamperedProblem).isNotNull();
        assertThat(tamperedProblem.path("status").asInt()).isEqualTo(422);
        assertThat(tamperedProblem.path("errorCode").asText()).isEqualTo("INVALID_HMAC_OR_NONCE");
        assertThat(tamperedProblem.path("traceId").asText()).isEqualTo("corr-tampered-422");

        // 5. Missing headers / wrong nonce / stale timestamp -> 422; unknown ID -> 404
        HttpHeaders missingMacHeaders = new HttpHeaders();
        missingMacHeaders.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<JsonNode> missingHeaderResponse = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, missingMacHeaders),
                JsonNode.class,
                tamperedChallenge.id());
        assertThat(missingHeaderResponse.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        String wrongNonceMac = computeHmacSha512(rawUpdateBody, freshTs, tamperedChallenge.salt());
        ResponseEntity<JsonNode> wrongNonceResponse = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, buildSignedHeaders(
                        wrongNonceMac, freshTs, "deadbeef".repeat(4), "corr-nonce-422")),
                JsonNode.class,
                tamperedChallenge.id());
        assertThat(wrongNonceResponse.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        String staleTs = String.valueOf((System.currentTimeMillis() - 300_000L) * 1_000L);
        String staleMac = computeHmacSha512(rawUpdateBody, staleTs, tamperedChallenge.salt());
        ResponseEntity<JsonNode> staleTsResponse = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, buildSignedHeaders(
                        staleMac, staleTs, tamperedChallenge.challengeNonce(), "corr-stale-422")),
                JsonNode.class,
                tamperedChallenge.id());
        assertThat(staleTsResponse.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        ResponseEntity<JsonNode> notFoundResponse = restTemplate.exchange(
                "/api/v1/transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(rawUpdateBody, buildSignedHeaders(
                        wrongNonceMac, freshTs, tamperedChallenge.challengeNonce(), "corr-404")),
                JsonNode.class,
                UUID.randomUUID());
        assertThat(notFoundResponse.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(notFoundResponse.getBody().path("errorCode").asText()).isEqualTo("RESOURCE_NOT_FOUND");

        // 6. Vulnerable endpoint intentionally returns 200 OK on initial & duplicate replay (and optional MAC)
        TransactionChallengeResponse vulnChallenge = initiateFresh("800.00", "USD", "Vulnerable fixture");
        String vulnBody = "{\"amount\":9999.99,\"currency\":\"USD\",\"description\":\"Replayed unguarded\"}";
        String vulnMac = computeHmacSha512(
                vulnBody,
                String.valueOf(vulnChallenge.serverTimestampMicros()),
                vulnChallenge.salt());

        HttpHeaders vulnHeaders = new HttpHeaders();
        vulnHeaders.setContentType(MediaType.APPLICATION_JSON);
        vulnHeaders.set("X-Frugal-Mac", vulnMac);

        ResponseEntity<TransactionResponse> vulnFirst = restTemplate.exchange(
                "/api/v1/vulnerable-transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(vulnBody, vulnHeaders),
                TransactionResponse.class,
                vulnChallenge.id());
        ResponseEntity<TransactionResponse> vulnReplay = restTemplate.exchange(
                "/api/v1/vulnerable-transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(vulnBody, vulnHeaders),
                TransactionResponse.class,
                vulnChallenge.id());
        ResponseEntity<TransactionResponse> vulnNoHeader = restTemplate.exchange(
                "/api/v1/vulnerable-transactions/{id}",
                HttpMethod.PUT,
                new HttpEntity<>(vulnBody, missingMacHeaders),
                TransactionResponse.class,
                vulnChallenge.id());

        assertThat(vulnFirst.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(vulnFirst.getBody().status()).isEqualTo("COMMITTED_VULNERABLE");
        assertThat(vulnReplay.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(vulnReplay.getBody().status()).isEqualTo("COMMITTED_VULNERABLE");
        assertThat(vulnNoHeader.getStatusCode()).isEqualTo(HttpStatus.OK);

        // 7. Audit endpoint lists persisted challenge, commit, 409 block, 422 rejection, and vulnerable replay events
        ResponseEntity<ReplayAuditEventResponse[]> auditResponse = restTemplate.getForEntity(
                "/api/v1/transactions/audit", ReplayAuditEventResponse[].class);

        assertThat(auditResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(auditResponse.getBody()).isNotNull();
        List<ReplayAuditEventResponse> events = Arrays.asList(auditResponse.getBody());
        assertThat(events)
                .extracting(ReplayAuditEventResponse::eventType)
                .contains(
                        "CHALLENGE_ISSUED",
                        "SECURE_UPDATE_COMMITTED",
                        "REPLAY_REJECTED",
                        "INVALID_MAC",
                        "NONCE_MISMATCH",
                        "STALE_TIMESTAMP",
                        "VULNERABLE_REPLAY_ACCEPTED");
        assertThat(events)
                .filteredOn(e -> "REPLAY_REJECTED".equals(e.eventType()))
                .anySatisfy(e -> {
                    assertThat(e.httpStatus()).isEqualTo(409);
                    assertThat(e.maskedHmac()).contains("***");
                    assertThat(e.maskedHmac()).doesNotContain(validMac);
                });
    }

    @Test
    void invalidCreatePayloadReturns400ValidationProblemDetailAndOpsEndpointsAreAccessible() {
        ResponseEntity<JsonNode> invalidCreate = restTemplate.postForEntity(
                "/api/v1/transactions",
                new CreateTransactionRequest(new BigDecimal("-10.00"), "US", ""),
                JsonNode.class);

        assertThat(invalidCreate.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(invalidCreate.getBody()).isNotNull();
        assertThat(invalidCreate.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_FAILED");
        assertThat(invalidCreate.getBody().path("errors").isObject()).isTrue();

        ResponseEntity<JsonNode> health = restTemplate.getForEntity("/actuator/health", JsonNode.class);
        assertThat(health.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(health.getBody().path("status").asText()).isEqualTo("UP");

        ResponseEntity<JsonNode> metrics = restTemplate.getForEntity("/actuator/metrics", JsonNode.class);
        assertThat(metrics.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(metrics.getBody().path("names").isArray()).isTrue();

        ResponseEntity<JsonNode> openApi = restTemplate.getForEntity("/v3/api-docs", JsonNode.class);
        assertThat(openApi.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode paths = openApi.getBody().path("paths");
        assertThat(paths.has("/api/v1/transactions")).isTrue();
        assertThat(paths.has("/api/v1/transactions/{id}")).isTrue();
        assertThat(paths.has("/api/v1/vulnerable-transactions/{id}")).isTrue();
        assertThat(paths.has("/api/v1/transactions/audit")).isTrue();
        assertThat(paths.has("/api/v1/canvas/state")).isTrue();
    }

    private TransactionChallengeResponse initiateFresh(String amount, String currency, String desc) {
        ResponseEntity<TransactionChallengeResponse> response = restTemplate.postForEntity(
                "/api/v1/transactions",
                new CreateTransactionRequest(new BigDecimal(amount), currency, desc),
                TransactionChallengeResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        return response.getBody();
    }

    private HttpHeaders buildSignedHeaders(String mac, String timestampMicros, String nonce, String correlationId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Frugal-Mac", mac);
        headers.set("X-Frugal-Timestamp", timestampMicros);
        headers.set("X-Challenge-Nonce", nonce);
        headers.set("X-Correlation-Id", correlationId);
        return headers;
    }

    private String computeHmacSha512(String rawBody, String timestampMicros, String salt) throws Exception {
        String material = rawBody + ":" + timestampMicros + ":" + salt;
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(hmacSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        return HexFormat.of().formatHex(mac.doFinal(material.getBytes(StandardCharsets.UTF_8)));
    }
}
