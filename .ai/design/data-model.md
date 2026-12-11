# Data Model (ERD)

```mermaid
erDiagram
    TRANSACTIONS {
        UUID id PK
        VARCHAR_64 external_tx_ref UK
        VARCHAR_128 challenge_nonce
        BIGINT server_timestamp_micros
        VARCHAR_64 salt
        VARCHAR_32 status
        DECIMAL amount
        VARCHAR_64 currency
        VARCHAR_256 last_hmac_signature
        BOOLEAN nonce_consumed
        BIGINT version
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }
    REPLAY_AUDIT_EVENTS {
        UUID id PK
        UUID transaction_id FK
        VARCHAR_64 event_type
        VARCHAR_128 presented_hmac
        INT http_status
        VARCHAR_255 detail
        TIMESTAMP created_at
    }
    TRANSACTIONS ||--o{ REPLAY_AUDIT_EVENTS : logs
```

## Indexes & Concurrency
- `idx_tx_external_ref` (unique) on `transactions(external_tx_ref)`
- `idx_replay_tx_created` on `replay_audit_events(transaction_id, created_at)`
- Optimistic locking `@Version` on `TransactionEntity` + atomic `nonce_consumed` check-and-flip inside `@Transactional` / `ConcurrentHashMap` guard so concurrent identical replays within 150ms deterministically receive `409 Conflict`.
