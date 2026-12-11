CREATE TABLE transactions (
    id UUID PRIMARY KEY,
    external_tx_ref VARCHAR(64) NOT NULL UNIQUE,
    challenge_nonce VARCHAR(128) NOT NULL,
    server_timestamp_micros BIGINT NOT NULL,
    salt VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    amount DECIMAL(19, 4) NOT NULL,
    currency VARCHAR(16) NOT NULL,
    description VARCHAR(255) NOT NULL,
    last_hmac_signature VARCHAR(256),
    nonce_consumed BOOLEAN NOT NULL DEFAULT FALSE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE replay_audit_events (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    presented_hmac VARCHAR(256),
    http_status INT NOT NULL,
    detail VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_replay_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
);

CREATE INDEX idx_replay_tx_created ON replay_audit_events(transaction_id, created_at DESC);

CREATE TABLE canvas_interactions (
    id UUID PRIMARY KEY,
    session_id VARCHAR(64) NOT NULL,
    sequence_num BIGINT NOT NULL,
    action_type VARCHAR(64) NOT NULL,
    drag_delta_x INT NOT NULL,
    latency_ms BIGINT NOT NULL,
    boundary_status VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
