package com.frugal.testbed.modules.replay;

import com.frugal.testbed.modules.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "transactions")
public class TransactionEntity extends BaseEntity {

    @Column(name = "external_tx_ref", nullable = false, unique = true, length = 64)
    private String externalTxRef;

    @Column(name = "challenge_nonce", nullable = false, length = 128)
    private String challengeNonce;

    @Column(name = "server_timestamp_micros", nullable = false)
    private long serverTimestampMicros;

    @Column(name = "salt", nullable = false, length = 64)
    private String salt;

    @Column(name = "status", nullable = false, length = 32)
    private String status;

    @Column(name = "amount", nullable = false, precision = 19, scale = 4)
    private BigDecimal amount;

    @Column(name = "currency", nullable = false, length = 16)
    private String currency;

    @Column(name = "description", nullable = false, length = 255)
    private String description;

    @Column(name = "last_hmac_signature", length = 256)
    private String lastHmacSignature;

    @Column(name = "nonce_consumed", nullable = false)
    private boolean nonceConsumed;

    protected TransactionEntity() {}

    public TransactionEntity(
            String externalTxRef,
            String challengeNonce,
            long serverTimestampMicros,
            String salt,
            BigDecimal amount,
            String currency,
            String description) {
        this.externalTxRef = externalTxRef;
        this.challengeNonce = challengeNonce;
        this.serverTimestampMicros = serverTimestampMicros;
        this.salt = salt;
        this.status = "PENDING";
        this.amount = amount;
        this.currency = currency;
        this.description = description;
        this.nonceConsumed = false;
    }

    public void commitSecurely(BigDecimal amount, String currency, String description, String hmacSignature) {
        this.amount = amount;
        this.currency = currency;
        this.description = description;
        this.lastHmacSignature = hmacSignature;
        this.nonceConsumed = true;
        this.status = "COMMITTED";
    }

    public void overwriteWithoutGuard(BigDecimal amount, String currency, String description, String hmacSignature) {
        this.amount = amount;
        this.currency = currency;
        this.description = description;
        this.lastHmacSignature = hmacSignature;
        this.status = "COMMITTED_VULNERABLE";
    }

    public String getExternalTxRef() { return externalTxRef; }
    public String getChallengeNonce() { return challengeNonce; }
    public long getServerTimestampMicros() { return serverTimestampMicros; }
    public String getSalt() { return salt; }
    public String getStatus() { return status; }
    public BigDecimal getAmount() { return amount; }
    public String getCurrency() { return currency; }
    public String getDescription() { return description; }
    public String getLastHmacSignature() { return lastHmacSignature; }
    public boolean isNonceConsumed() { return nonceConsumed; }
}
