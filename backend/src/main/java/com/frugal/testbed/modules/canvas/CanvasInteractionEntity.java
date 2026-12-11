package com.frugal.testbed.modules.canvas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "canvas_interactions")
public class CanvasInteractionEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @Column(name = "sequence_num", nullable = false)
    private long sequenceNum;

    @Column(name = "action_type", nullable = false, length = 64)
    private String actionType;

    @Column(name = "drag_delta_x", nullable = false)
    private int dragDeltaX;

    @Column(name = "latency_ms", nullable = false)
    private long latencyMs;

    @Column(name = "boundary_status", nullable = false, length = 64)
    private String boundaryStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected CanvasInteractionEntity() {}

    public CanvasInteractionEntity(
            String sessionId,
            long sequenceNum,
            String actionType,
            int dragDeltaX,
            long latencyMs,
            String boundaryStatus) {
        this.sessionId = sessionId;
        this.sequenceNum = sequenceNum;
        this.actionType = actionType;
        this.dragDeltaX = dragDeltaX;
        this.latencyMs = latencyMs;
        this.boundaryStatus = boundaryStatus;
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
    public String getSessionId() { return sessionId; }
    public long getSequenceNum() { return sequenceNum; }
    public String getActionType() { return actionType; }
    public int getDragDeltaX() { return dragDeltaX; }
    public long getLatencyMs() { return latencyMs; }
    public String getBoundaryStatus() { return boundaryStatus; }
    public Instant getCreatedAt() { return createdAt; }
}
