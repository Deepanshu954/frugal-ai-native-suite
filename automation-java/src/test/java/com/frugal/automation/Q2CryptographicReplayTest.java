package com.frugal.automation;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import java.lang.System.Logger;
import java.lang.System.Logger.Level;

/**
 * Q2: Cryptographic Replay Testing, Stateful Nonces & Hash-Chain API Chaining.
 * - Executes POST to mint transaction ID, challenge nonce, server microsecond timestamp, and salt.
 * - Dynamically computes HMAC-SHA512 X-Frugal-Mac header and sends authenticated PUT.
 * - Duplicates and replays the exact identical packet within <= 150ms.
 * - Verifies 409 Conflict on hardened gateway and logs HIGH-RISK VULNERABILITY ALERT on 200 OK replay.
 */
class Q2CryptographicReplayTest {

    private static final Logger log = System.getLogger(Q2CryptographicReplayTest.class.getName());
    private static final String BACKEND_URL =
            System.getProperty("backend.url", "http://localhost:8080");
    private static final String HMAC_SECRET = System.getProperty(
            "frugal.hmac.secret",
            "frugal-local-eval-hmac-sha512-secret-key-2026-change-in-prod");

    @BeforeAll
    static void setupBaseUri() {
        RestAssured.baseURI = BACKEND_URL;
        // Warm up RestAssured + Groovy JsonPath parser outside timed replay window
        given().get("/actuator/health").then().statusCode(200).extract().jsonPath().getString("status");
    }

    @Test
    @DisplayName("Q2 Hardened Gateway: Dynamic HMAC-SHA512 PUT succeeds (200) and <=150ms replay returns 409 Conflict")
    void chainedHmacAndReplayRejection() {
        Response postRes = given()
                .contentType(ContentType.JSON)
                .body("{\"amount\":100.00,\"currency\":\"USD\",\"description\":\"Initial chain order\"}")
                .when()
                .post("/api/v1/transactions")
                .then()
                .statusCode(201)
                .extract()
                .response();

        String txId = postRes.getHeader("X-Transaction-Id");
        String nonce = postRes.getHeader("X-Challenge-Nonce");
        String serverMicros = postRes.getHeader("X-Server-Timestamp-Micros");
        String salt = postRes.getHeader("X-Crypto-Salt");

        assertThat(txId).isNotBlank();
        assertThat(nonce).isNotBlank();
        assertThat(serverMicros).isNotBlank();
        assertThat(salt).isNotBlank();

        String putBody = "{\"amount\":250.75,\"currency\":\"USD\",\"description\":\"Authenticated ledger settlement\"}";
        String clientMicros = String.valueOf(System.currentTimeMillis() * 1_000L);
        String mac = HmacSha512Signer.sign(HMAC_SECRET, putBody, clientMicros, salt);

        long firstStartNs = System.nanoTime();
        Response putRes = given()
                .contentType(ContentType.JSON)
                .header("X-Frugal-Mac", mac)
                .header("X-Frugal-Timestamp", clientMicros)
                .header("X-Challenge-Nonce", nonce)
                .body(putBody)
                .when()
                .put("/api/v1/transactions/" + txId)
                .then()
                .statusCode(200)
                .extract()
                .response();
        long putCompletedNs = System.nanoTime();

        // Replay exact same payload, timestamp, and X-Frugal-Mac within <= 150 ms
        Response replayRes = given()
                .contentType(ContentType.JSON)
                .header("X-Frugal-Mac", mac)
                .header("X-Frugal-Timestamp", clientMicros)
                .header("X-Challenge-Nonce", nonce)
                .body(putBody)
                .when()
                .put("/api/v1/transactions/" + txId)
                .then()
                .extract()
                .response();
        long replayElapsedMs = (System.nanoTime() - firstStartNs) / 1_000_000L;
        long gapMs = (System.nanoTime() - putCompletedNs) / 1_000_000L;

        assertThat(putRes.jsonPath().getBoolean("nonceConsumed")).isTrue();
        log.log(Level.INFO, "Q2 Replay executed gap={0}ms total={1}ms status={2}", gapMs, replayElapsedMs, replayRes.statusCode());
        assertThat(gapMs).isLessThanOrEqualTo(150L);
        assertThat(replayRes.statusCode()).isIn(409, 422);
        assertThat(replayRes.jsonPath().getString("errorCode")).isEqualTo("REPLAY_ATTACK_DETECTED");
    }

    @Test
    @DisplayName("Q2 Vulnerability Detector: Emits HIGH-RISK DATA-MUTATION VULNERABILITY ALERT if replay returns 200 OK")
    void detectsAndAlertsOnVulnerableReplayEndpoint() {
        Response postRes = given()
                .contentType(ContentType.JSON)
                .body("{\"amount\":50.00,\"currency\":\"USD\",\"description\":\"Vulnerability probe\"}")
                .when()
                .post("/api/v1/transactions")
                .then()
                .statusCode(201)
                .extract()
                .response();

        String txId = postRes.getHeader("X-Transaction-Id");
        String salt = postRes.getHeader("X-Crypto-Salt");
        String putBody = "{\"amount\":999.99,\"currency\":\"USD\",\"description\":\"Unguarded replay probe\"}";
        String tsMicros = String.valueOf(System.currentTimeMillis() * 1_000L);
        String mac = HmacSha512Signer.sign(HMAC_SECRET, putBody, tsMicros, salt);

        given()
                .contentType(ContentType.JSON)
                .header("X-Frugal-Mac", mac)
                .body(putBody)
                .when()
                .put("/api/v1/vulnerable-transactions/" + txId)
                .then()
                .statusCode(200);

        Response replayRes = given()
                .contentType(ContentType.JSON)
                .header("X-Frugal-Mac", mac)
                .body(putBody)
                .when()
                .put("/api/v1/vulnerable-transactions/" + txId)
                .then()
                .extract()
                .response();

        boolean alertTriggered = false;
        if (replayRes.statusCode() == 200 || replayRes.statusCode() == 201) {
            alertTriggered = true;
            log.log(Level.ERROR,
                    "HIGH-RISK DATA-MUTATION VULNERABILITY ALERT: Endpoint /api/v1/vulnerable-transactions/{0} accepted duplicate replay (HTTP {1})",
                    txId, replayRes.statusCode());
        }
        assertThat(alertTriggered).isTrue();
    }
}
