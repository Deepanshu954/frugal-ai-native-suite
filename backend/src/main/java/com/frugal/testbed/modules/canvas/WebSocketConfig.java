package com.frugal.testbed.modules.canvas;

import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

/**
 * Registers the live telemetry WebSocket endpoint with origin allowlisting aligned to CORS policy.
 */
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final CanvasWebSocketHandler canvasWebSocketHandler;
    private final String[] allowedOrigins;

    public WebSocketConfig(
            CanvasWebSocketHandler canvasWebSocketHandler,
            @Value("${frugal.security.allowed-origins:http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000}")
                    String allowedOriginsCsv) {
        this.canvasWebSocketHandler = canvasWebSocketHandler;
        this.allowedOrigins = Arrays.stream(allowedOriginsCsv.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isBlank())
                .toArray(String[]::new);
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(canvasWebSocketHandler, "/ws/canvas-stream")
                .setAllowedOrigins(allowedOrigins);
    }
}
