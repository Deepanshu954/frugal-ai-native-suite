package com.frugal.testbed.modules.canvas;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RecordCanvasInteractionRequest(
        @NotBlank @Size(max = 64) String sessionId,
        @Min(0) long sequenceNum,
        @NotBlank @Size(max = 64) String actionType,
        int dragDeltaX,
        @Min(0) long latencyMs,
        @NotBlank @Size(max = 64) String boundaryStatus
) {}
