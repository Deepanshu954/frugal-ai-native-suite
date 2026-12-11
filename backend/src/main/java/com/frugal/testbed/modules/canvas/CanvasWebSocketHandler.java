package com.frugal.testbed.modules.canvas;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class CanvasWebSocketHandler extends TextWebSocketHandler {

    private final CanvasStreamService streamService;
    private final ObjectMapper objectMapper;

    public CanvasWebSocketHandler(CanvasStreamService streamService, ObjectMapper objectMapper) {
        this.streamService = streamService;
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        streamService.register(session);
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        JsonNode node = objectMapper.readTree(message.getPayload());
        String action = node.path("action").asText("");
        switch (action) {
            case "TRIGGER_LOADING" -> streamService.broadcastManualPhase("LOADING", "12500.50", false);
            case "TRIGGER_ACTIVE" -> streamService.broadcastManualPhase("ACTIVE", "12500.50", false);
            case "INJECT_CORRUPTION" -> streamService.broadcastManualPhase("ACTIVE", "1e+7", true);
            default -> { /* ignore heartbeat */ }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        streamService.unregister(session);
    }
}
