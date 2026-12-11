package com.frugal.testbed.modules.replay;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReplayAuditEventRepository extends JpaRepository<ReplayAuditEventEntity, UUID> {
    List<ReplayAuditEventEntity> findTop30ByOrderByCreatedAtDesc();
}
