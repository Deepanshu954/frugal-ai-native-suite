package com.frugal.testbed.modules.canvas;

public record CanvasFrameMessage(
        long seq,
        String phase,
        String balanceDisplay,
        int targetX,
        int targetY,
        int targetWidth,
        int targetHeight,
        String targetColor,
        long serverEpochMicros,
        boolean corrupted
) {}
