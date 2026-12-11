package com.frugal.testbed.modules.replay;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "replay_audit_events")
public class ReplayAuditEventEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "transaction_id", nullable = false)
    private UUID transactionId;

    @Column(name = "event_type", nullable = false, length = 64)
    private String eventType;

    @Column(name = "presented_hmac", length = 256)
    private String presentedHmac;

    @Column(name = "http_status", nullable = false)
    private int httpStatus;

    @Column(name = "detail", nullable = false, length = 255)
    private String detail;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ReplayAuditEventEntity() {}

    public ReplayAuditEventEntity(
            UUID transactionId,
            String eventType,
            String presentedHmac,
            int httpStatus,
            String detail) {
        this.transactionId = transactionId;
        this.eventType = eventType;
        this.presentedHmac = presentedHmac;
        this.httpStatus = httpStatus;
        this.detail = detail;
    }

    @PrePersist
    void onPersist() {
        if (this.id == null) {
            this.id = UUID.randomUUID();
        }
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public UUID getTransactionId() { return transactionId; }
    public String getEventType() { return eventType; }
    public String getPresentedHmac() { return presentedHmac; }
    public int getHttpStatus() { return httpStatus; }
    public String getDetail() { return detail; }
    public Instant getCreatedAt() { return createdAt; }
}
