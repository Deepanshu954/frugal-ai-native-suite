package com.frugal.testbed.modules.canvas;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/v1/canvas")
public class CanvasController {

    private final CanvasStreamService streamService;

    public CanvasController(CanvasStreamService streamService) {
        this.streamService = streamService;
    }

    @GetMapping("/state")
    @Operation(summary = "Get latest canvas WebSocket frame state")
    public ResponseEntity<CanvasFrameMessage> getState() {
        return ResponseEntity.ok(streamService.currentFrame());
    }

    @PostMapping("/corrupt")
    @Operation(summary = "Broadcast a deliberate corrupted mathematical state frame for boundary verification")
    public ResponseEntity<CanvasFrameMessage> triggerCorruption(
            @RequestParam(defaultValue = "1e+7") @Size(max = 32) String balanceDisplay) {
        return ResponseEntity.ok(streamService.broadcastManualPhase("ACTIVE", balanceDisplay, true));
    }

    @PostMapping("/interactions")
    @Operation(summary = "Record completed canvas Hover -> Drag -> Click telemetry")
    public ResponseEntity<CanvasInteractionEntity> recordInteraction(
            @Valid @RequestBody RecordCanvasInteractionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(streamService.recordInteraction(request));
    }

    @GetMapping("/interactions")
    @Operation(summary = "List recent canvas interaction telemetry records")
    public ResponseEntity<List<CanvasInteractionEntity>> listInteractions() {
        return ResponseEntity.ok(streamService.recentInteractions());
    }
}
