package com.frugal.testbed;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.frugal.testbed.modules.canvas.CanvasFrameMessage;
import com.frugal.testbed.modules.canvas.RecordCanvasInteractionRequest;
import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class CanvasModuleTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void canvasStateCorruptAndInteractionTelemetryEndpointsWork() {
        ResponseEntity<CanvasFrameMessage> stateResponse = restTemplate.getForEntity(
                "/api/v1/canvas/state", CanvasFrameMessage.class);
        assertThat(stateResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        CanvasFrameMessage state = stateResponse.getBody();
        assertThat(state).isNotNull();
        assertThat(state.phase()).isIn("LOADING", "ACTIVE");
        assertThat(state.balanceDisplay()).isNotBlank();
        assertThat(state.targetWidth()).isEqualTo(140);
        assertThat(state.targetHeight()).isEqualTo(80);
        assertThat(state.targetColor()).startsWith("#");

        ResponseEntity<CanvasFrameMessage> corruptResponse = restTemplate.postForEntity(
                "/api/v1/canvas/corrupt", null, CanvasFrameMessage.class);
        assertThat(corruptResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(corruptResponse.getBody()).isNotNull();
        assertThat(corruptResponse.getBody().corrupted()).isTrue();
        assertThat(corruptResponse.getBody().phase()).isEqualTo("ACTIVE");
        assertThat(corruptResponse.getBody().balanceDisplay()).isEqualTo("1e+7");

        RecordCanvasInteractionRequest validInteraction = new RecordCanvasInteractionRequest(
                "qa-session-01",
                state.seq(),
                "HOVER_DRAG_CLICK",
                15,
                46L,
                "SAFE");
        ResponseEntity<JsonNode> createdInteraction = restTemplate.postForEntity(
                "/api/v1/canvas/interactions", validInteraction, JsonNode.class);
        assertThat(createdInteraction.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(createdInteraction.getBody()).isNotNull();
        String createdId = createdInteraction.getBody().path("id").asText();
        assertThat(createdId).isNotBlank();
        assertThat(createdInteraction.getBody().path("sessionId").asText()).isEqualTo("qa-session-01");
        assertThat(createdInteraction.getBody().path("dragDeltaX").asInt()).isEqualTo(15);

        ResponseEntity<JsonNode[]> listResponse = restTemplate.getForEntity(
                "/api/v1/canvas/interactions", JsonNode[].class);
        assertThat(listResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(listResponse.getBody()).isNotNull();
        List<JsonNode> interactions = Arrays.asList(listResponse.getBody());
        assertThat(interactions)
                .anySatisfy(node -> assertThat(node.path("id").asText()).isEqualTo(createdId));

        ResponseEntity<JsonNode> invalidInteraction = restTemplate.postForEntity(
                "/api/v1/canvas/interactions",
                new RecordCanvasInteractionRequest("", -1L, "", 0, -5L, ""),
                JsonNode.class);
        assertThat(invalidInteraction.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(invalidInteraction.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void webSocketStreamDeliversInitialScheduledAndTriggeredFrames() throws Exception {
        BlockingQueue<CanvasFrameMessage> receivedFrames = new LinkedBlockingQueue<>();
        StandardWebSocketClient client = new StandardWebSocketClient();
        WebSocketSession session = client.execute(
                new TextWebSocketHandler() {
                    @Override
                    protected void handleTextMessage(WebSocketSession wsSession, TextMessage message) throws Exception {
                        receivedFrames.offer(objectMapper.readValue(message.getPayload(), CanvasFrameMessage.class));
                    }
                },
                null,
                URI.create("ws://localhost:" + port + "/ws/canvas-stream"))
                .get(5, TimeUnit.SECONDS);

        try {
            CanvasFrameMessage initial = receivedFrames.poll(5, TimeUnit.SECONDS);
            assertThat(initial).isNotNull();
            assertThat(initial.phase()).isIn("LOADING", "ACTIVE");

            // Scheduled tick broadcasts a subsequent frame with higher sequence number
            CanvasFrameMessage scheduledTick = awaitMatchingFrame(
                    receivedFrames,
                    frame -> frame.seq() > initial.seq(),
                    5000);
            assertThat(scheduledTick).isNotNull();

            // Client action triggers corrupted 1e+7 broadcast
            session.sendMessage(new TextMessage("{\"action\":\"INJECT_CORRUPTION\"}"));
            CanvasFrameMessage corruptedFrame = awaitMatchingFrame(
                    receivedFrames,
                    frame -> frame.corrupted() && "1e+7".equals(frame.balanceDisplay()),
                    5000);
            assertThat(corruptedFrame).isNotNull();
            assertThat(corruptedFrame.phase()).isEqualTo("ACTIVE");

            // HTTP /corrupt endpoint also broadcasts to active WebSocket subscribers
            restTemplate.postForEntity(
                    "/api/v1/canvas/corrupt?balanceDisplay=9.99e12", null, CanvasFrameMessage.class);
            CanvasFrameMessage httpCorruptedFrame = awaitMatchingFrame(
                    receivedFrames,
                    frame -> frame.corrupted() && "9.99e12".equals(frame.balanceDisplay()),
                    5000);
            assertThat(httpCorruptedFrame).isNotNull();

            // Client actions trigger LOADING and ACTIVE non-corrupted frames
            session.sendMessage(new TextMessage("{\"action\":\"TRIGGER_LOADING\"}"));
            CanvasFrameMessage loadingFrame = awaitMatchingFrame(
                    receivedFrames,
                    frame -> !frame.corrupted() && "LOADING".equals(frame.phase()),
                    5000);
            assertThat(loadingFrame).isNotNull();

            session.sendMessage(new TextMessage("{\"action\":\"TRIGGER_ACTIVE\"}"));
            CanvasFrameMessage activeFrame = awaitMatchingFrame(
                    receivedFrames,
                    frame -> !frame.corrupted() && "ACTIVE".equals(frame.phase()),
                    5000);
            assertThat(activeFrame).isNotNull();
            assertThat(activeFrame.targetColor()).isEqualTo("#10b981");
        } finally {
            if (session.isOpen()) {
                session.close();
            }
        }
    }

    @Test
    void rejectsOversizedInputsAndUntrustedWebSocketOrigins() {
        ResponseEntity<JsonNode> oversizedParam = restTemplate.postForEntity(
                "/api/v1/canvas/corrupt?balanceDisplay=" + "9".repeat(40),
                null,
                JsonNode.class);
        assertThat(oversizedParam.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(oversizedParam.getBody()).isNotNull();
        assertThat(oversizedParam.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_FAILED");

        ResponseEntity<JsonNode> oversizedBody = restTemplate.postForEntity(
                "/api/v1/canvas/interactions",
                new RecordCanvasInteractionRequest("s".repeat(65), 1L, "DRAG", 10, 12L, "SAFE"),
                JsonNode.class);
        assertThat(oversizedBody.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(oversizedBody.getBody()).isNotNull();
        assertThat(oversizedBody.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_FAILED");

        StandardWebSocketClient client = new StandardWebSocketClient();
        WebSocketHttpHeaders untrustedHeaders = new WebSocketHttpHeaders();
        untrustedHeaders.setOrigin("https://evil.example");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> client.execute(
                        new TextWebSocketHandler() {},
                        untrustedHeaders,
                        URI.create("ws://localhost:" + port + "/ws/canvas-stream"))
                .get(5, TimeUnit.SECONDS))
                .isInstanceOf(Exception.class);
    }

    private CanvasFrameMessage awaitMatchingFrame(
            BlockingQueue<CanvasFrameMessage> queue,
            Predicate<CanvasFrameMessage> matcher,
            long timeoutMs) throws InterruptedException {
        long deadlineNanos = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        while (System.nanoTime() < deadlineNanos) {
            long remainingMs = Math.max(1L, TimeUnit.NANOSECONDS.toMillis(deadlineNanos - System.nanoTime()));
            CanvasFrameMessage frame = queue.poll(remainingMs, TimeUnit.MILLISECONDS);
            if (frame != null && matcher.test(frame)) {
                return frame;
            }
        }
        return null;
    }
}
