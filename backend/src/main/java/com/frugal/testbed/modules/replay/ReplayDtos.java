package com.frugal.testbed.modules.replay;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class ReplayDtos {
    private ReplayDtos() {}

    public record CreateTransactionRequest(
            @NotNull @DecimalMin("0.01") BigDecimal amount,
            @NotBlank @Size(min = 3, max = 16) String currency,
            @NotBlank @Size(max = 255) String description
    ) {}

    public record UpdateTransactionRequest(
            @NotNull @DecimalMin("0.01") BigDecimal amount,
            @NotBlank @Size(min = 3, max = 16) String currency,
            @NotBlank @Size(max = 255) String description
    ) {}

    public record TransactionChallengeResponse(
            UUID id,
            String externalTxRef,
            String status,
            String challengeNonce,
            long serverTimestampMicros,
            String salt,
            BigDecimal amount,
            String currency
    ) {}

    public record TransactionResponse(
            UUID id,
            String externalTxRef,
            String status,
            BigDecimal amount,
            String currency,
            String description,
            boolean nonceConsumed,
            Instant updatedAt
    ) {}

    public record ReplayAuditEventResponse(
            UUID id,
            UUID transactionId,
            String eventType,
            String maskedHmac,
            int httpStatus,
            String detail,
            Instant createdAt
    ) {}
}
