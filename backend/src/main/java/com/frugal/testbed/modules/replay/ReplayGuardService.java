package com.frugal.testbed.modules.replay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.frugal.testbed.modules.common.InvalidHmacException;
import com.frugal.testbed.modules.common.ReplayConflictException;
import com.frugal.testbed.modules.common.ResourceNotFoundException;
import com.frugal.testbed.modules.replay.ReplayDtos.CreateTransactionRequest;
import com.frugal.testbed.modules.replay.ReplayDtos.ReplayAuditEventResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.TransactionChallengeResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.TransactionResponse;
import com.frugal.testbed.modules.replay.ReplayDtos.UpdateTransactionRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ReplayGuardService {

    private final TransactionRepository txRepo;
    private final ReplayAuditEventRepository auditRepo;
    private final HmacSignerService hmacSigner;
    private final ObjectMapper objectMapper;
    private final Validator validator;
    private final SecureRandom random = new SecureRandom();
    private final Set<String> seenSignatures = ConcurrentHashMap.newKeySet();
    private final long replayWindowMicros;

    public ReplayGuardService(
            TransactionRepository txRepo,
            ReplayAuditEventRepository auditRepo,
            HmacSignerService hmacSigner,
            ObjectMapper objectMapper,
            Validator validator,
            @Value("${frugal.security.replay-window-ms:60000}") long replayWindowMs) {
        this.txRepo = txRepo;
        this.auditRepo = auditRepo;
        this.hmacSigner = hmacSigner;
        this.objectMapper = objectMapper;
        this.validator = validator;
        this.replayWindowMicros = replayWindowMs * 1_000L;
    }

    @Transactional(rollbackFor = Exception.class)
    public TransactionChallengeResponse initiate(CreateTransactionRequest req) {
        String ref = "TX-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String nonce = randomHex(16);
        String salt = randomHex(8);
        long serverMicros = System.currentTimeMillis() * 1_000L + (System.nanoTime() % 1_000L);

        TransactionEntity saved = txRepo.save(new TransactionEntity(
                ref, nonce, serverMicros, salt, req.amount(), req.currency(), req.description()));
        recordAudit(saved.getId(), "CHALLENGE_ISSUED", null, 201, "Nonce & salt generated");

        return new TransactionChallengeResponse(
                saved.getId(), saved.getExternalTxRef(), saved.getStatus(),
                saved.getChallengeNonce(), saved.getServerTimestampMicros(),
                saved.getSalt(), saved.getAmount(), saved.getCurrency());
    }

    @Transactional(rollbackFor = Exception.class, noRollbackFor = { ReplayConflictException.class,
            InvalidHmacException.class })
    public TransactionResponse updateWithReplayProtection(
            UUID id, String rawBody, String macHeader, String tsHeader, String nonceHeader) {
        if (macHeader == null || macHeader.isBlank() || tsHeader == null || tsHeader.isBlank() || nonceHeader == null
                || nonceHeader.isBlank()) {
            throw new InvalidHmacException("Missing X-Frugal-Mac, X-Frugal-Timestamp, or X-Challenge-Nonce header");
        }

        TransactionEntity entity = txRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found: " + id));

        String signatureKey = id + ":" + macHeader.trim().toLowerCase();
        if (entity.isNonceConsumed() || seenSignatures.contains(signatureKey)) {
            recordAudit(id, "REPLAY_REJECTED", macHeader, 409, "Duplicate replay payload or consumed nonce rejected");
            throw new ReplayConflictException(
                    "Replay attack detected: challenge nonce or X-Frugal-Mac already consumed");
        }

        if (!entity.getChallengeNonce().equals(nonceHeader.trim())) {
            recordAudit(id, "NONCE_MISMATCH", macHeader, 422, "Challenge nonce mismatch");
            throw new InvalidHmacException("Invalid challenge nonce");
        }

        long clientMicros = parseMicros(tsHeader);
        long nowMicros = System.currentTimeMillis() * 1_000L;
        if (Math.abs(nowMicros - clientMicros) > replayWindowMicros) {
            recordAudit(id, "STALE_TIMESTAMP", macHeader, 422, "Timestamp outside replay window");
            throw new InvalidHmacException("Timestamp expired outside replay window");
        }

        if (!hmacSigner.verifyMac(rawBody, tsHeader.trim(), entity.getSalt(), macHeader)) {
            recordAudit(id, "INVALID_MAC", macHeader, 422, "HMAC-SHA512 verification failed");
            throw new InvalidHmacException("Invalid X-Frugal-Mac HMAC-SHA512 signature");
        }

        UpdateTransactionRequest updateReq = parseAndValidate(rawBody);
        seenSignatures.add(signatureKey);
        entity.commitSecurely(updateReq.amount(), updateReq.currency(), updateReq.description(), macHeader.trim());
        TransactionEntity updated = txRepo.save(entity);
        recordAudit(id, "SECURE_UPDATE_COMMITTED", macHeader, 200, "Authenticated mutation committed; nonce burned");
        return toResponse(updated);
    }

    @Transactional(rollbackFor = Exception.class)
    public TransactionResponse updateWithoutReplayGuard(UUID id, String rawBody, String macHeader) {
        TransactionEntity entity = txRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found: " + id));
        UpdateTransactionRequest updateReq = parseAndValidate(rawBody);
        entity.overwriteWithoutGuard(updateReq.amount(), updateReq.currency(), updateReq.description(), macHeader);
        TransactionEntity updated = txRepo.save(entity);
        recordAudit(id, "VULNERABLE_REPLAY_ACCEPTED", macHeader, 200,
                "Simulated vulnerable node accepted unguarded mutation");
        return toResponse(updated);
    }

    public List<ReplayAuditEventResponse> recentAuditEvents() {
        return auditRepo.findTop30ByOrderByCreatedAtDesc().stream()
                .map(e -> new ReplayAuditEventResponse(
                        e.getId(), e.getTransactionId(), e.getEventType(),
                        maskMac(e.getPresentedHmac()), e.getHttpStatus(), e.getDetail(), e.getCreatedAt()))
                .toList();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordAudit(UUID txId, String type, String mac, int status, String detail) {
        auditRepo.save(new ReplayAuditEventEntity(txId, type, mac, status, detail));
    }

    private UpdateTransactionRequest parseAndValidate(String rawBody) {
        try {
            UpdateTransactionRequest req = objectMapper.readValue(rawBody, UpdateTransactionRequest.class);
            Set<ConstraintViolation<UpdateTransactionRequest>> violations = validator.validate(req);
            if (!violations.isEmpty()) {
                throw new InvalidHmacException("Validation error: " + violations.iterator().next().getMessage());
            }
            return req;
        } catch (InvalidHmacException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new InvalidHmacException("Malformed transaction JSON payload");
        }
    }

    private long parseMicros(String tsHeader) {
        try {
            return Long.parseLong(tsHeader.trim());
        } catch (NumberFormatException ex) {
            throw new InvalidHmacException("X-Frugal-Timestamp must be microsecond epoch integer");
        }
    }

    private String randomHex(int numBytes) {
        byte[] bytes = new byte[numBytes];
        random.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private String maskMac(String mac) {
        if (mac == null || mac.length() < 12)
            return "none";
        return mac.substring(0, 6) + "***" + mac.substring(mac.length() - 4);
    }

    private TransactionResponse toResponse(TransactionEntity e) {
        return new TransactionResponse(
                e.getId(), e.getExternalTxRef(), e.getStatus(), e.getAmount(),
                e.getCurrency(), e.getDescription(), e.isNonceConsumed(), e.getUpdatedAt());
    }
}
