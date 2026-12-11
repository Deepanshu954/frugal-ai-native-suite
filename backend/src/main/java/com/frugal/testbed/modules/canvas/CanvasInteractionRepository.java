package com.frugal.testbed.modules.canvas;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CanvasInteractionRepository extends JpaRepository<CanvasInteractionEntity, UUID> {
    List<CanvasInteractionEntity> findTop20ByOrderByCreatedAtDesc();
}
