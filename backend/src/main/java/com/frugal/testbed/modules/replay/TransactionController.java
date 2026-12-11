package com.frugal.testbed.modules.replay;

import com.frugal.testbed.modules.replay.ReplayDtos.CreateTransactionRequest;
import com.frugal.testbed.modules.replay.ReplayDtos.ReplayAuditEventResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.TransactionChallengeResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.TransactionResponse;
import io.github.resilience4j.ratelimiter.annotation.RateLimiter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes Q2 cryptographic challenge issuance, HMAC-SHA512 replay-guarded updates,
 * a simulated unguarded endpoint fixture, and replay audit history.
 */
@RestController
@RequestMapping("/api/v1")
@Tag(name = "Transactions & Replay Guard", description = "Q2 Cryptographic Nonce, HMAC-SHA512 & Replay Guard APIs")
public class TransactionController {

    private final ReplayGuardService replayGuardService;

    public TransactionController(ReplayGuardService replayGuardService) {
        this.replayGuardService = replayGuardService;
    }

    @PostMapping("/transactions")
    @Operation(summary = "Initiate a transaction and issue cryptographic challenge nonce, timestamp, and salt")
    public ResponseEntity<TransactionChallengeResponse> initiateTransaction(
            @Valid @RequestBody CreateTransactionRequest request) {
        TransactionChallengeResponse challenge = replayGuardService.initiate(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header("X-Transaction-Id", challenge.id().toString())
                .header("X-Challenge-Nonce", challenge.challengeNonce())
                .header("X-Server-Timestamp-Micros", String.valueOf(challenge.serverTimestampMicros()))
                .header("X-Crypto-Salt", challenge.salt())
                .body(challenge);
    }

    @PutMapping("/transactions/{id}")
    @RateLimiter(name = "transactionApi")
    @Operation(summary = "Update a transaction with single-use challenge nonce and HMAC-SHA512 replay protection")
    public ResponseEntity<TransactionResponse> updateTransaction(
            @PathVariable UUID id,
            @RequestBody(required = false) String rawBody,
            @RequestHeader(value = "X-Frugal-Mac", required = false) String macHeader,
            @RequestHeader(value = "X-Frugal-Timestamp", required = false) String timestampHeader,
            @RequestHeader(value = "X-Challenge-Nonce", required = false) String nonceHeader) {
        TransactionResponse updated = replayGuardService.updateWithReplayProtection(
                id, rawBody, macHeader, timestampHeader, nonceHeader);
        return ResponseEntity.ok(updated);
    }

    @PutMapping("/vulnerable-transactions/{id}")
    @Operation(summary = "Simulated unguarded transaction update fixture (intentionally accepts duplicate replays)")
    public ResponseEntity<TransactionResponse> updateVulnerableTransaction(
            @PathVariable UUID id,
            @RequestBody(required = false) String rawBody,
            @RequestHeader(value = "X-Frugal-Mac", required = false) String macHeader) {
        TransactionResponse updated = replayGuardService.updateWithoutReplayGuard(id, rawBody, macHeader);
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/transactions/audit")
    @Operation(summary = "List recent cryptographic challenge, commit, and replay rejection audit events")
    public ResponseEntity<List<ReplayAuditEventResponse>> listAuditEvents() {
        return ResponseEntity.ok(replayGuardService.recentAuditEvents());
    }
}
