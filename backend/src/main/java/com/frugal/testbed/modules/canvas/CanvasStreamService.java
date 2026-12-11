package com.frugal.testbed.modules.canvas;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

@Service
@Transactional(readOnly = true)
public class CanvasStreamService {

    private static final Logger log = LoggerFactory.getLogger(CanvasStreamService.class);

    private final Set<WebSocketSession> sessions = new CopyOnWriteArraySet<>();
    private final AtomicLong sequence = new AtomicLong(0);
    private final AtomicReference<CanvasFrameMessage> latestFrame = new AtomicReference<>();
    private final ObjectMapper objectMapper;
    private final CanvasInteractionRepository interactionRepository;
    private final int loadingTicks;
    private final int activeTicks;

    public CanvasStreamService(
            ObjectMapper objectMapper,
            CanvasInteractionRepository interactionRepository,
            @Value("${frugal.canvas.loading-ticks:2}") int loadingTicks,
            @Value("${frugal.canvas.active-ticks:6}") int activeTicks) {
        this.objectMapper = objectMapper;
        this.interactionRepository = interactionRepository;
        this.loadingTicks = Math.max(1, loadingTicks);
        this.activeTicks = Math.max(1, activeTicks);
        this.latestFrame.set(buildFrame(0, "LOADING", "12500.50", false));
    }

    public void register(WebSocketSession session) {
        sessions.add(session);
        sendToSession(session, currentFrame());
    }

    public void unregister(WebSocketSession session) {
        sessions.remove(session);
    }

    public CanvasFrameMessage currentFrame() {
        return latestFrame.get();
    }

    @Scheduled(fixedDelayString = "${frugal.canvas.tick-interval-ms:600}")
    public void broadcastScheduledTick() {
        long seq = sequence.incrementAndGet();
        int cycle = loadingTicks + activeTicks;
        int pos = (int) (seq % cycle);
        String phase = pos < loadingTicks ? "LOADING" : "ACTIVE";
        CanvasFrameMessage frame = buildFrame(seq, phase, "12500.50", false);
        latestFrame.set(frame);
        broadcast(frame);
    }

    public CanvasFrameMessage broadcastManualPhase(String phase, String balanceDisplay, boolean corrupted) {
        long seq = sequence.incrementAndGet();
        CanvasFrameMessage frame = buildFrame(seq, phase, balanceDisplay, corrupted);
        latestFrame.set(frame);
        broadcast(frame);
        return frame;
    }

    @Transactional(rollbackFor = Exception.class)
    public CanvasInteractionEntity recordInteraction(RecordCanvasInteractionRequest req) {
        CanvasInteractionEntity entity = new CanvasInteractionEntity(
                req.sessionId(),
                req.sequenceNum(),
                req.actionType(),
                req.dragDeltaX(),
                req.latencyMs(),
                req.boundaryStatus());
        return interactionRepository.save(entity);
    }

    public java.util.List<CanvasInteractionEntity> recentInteractions() {
        return interactionRepository.findTop20ByOrderByCreatedAtDesc();
    }

    private CanvasFrameMessage buildFrame(long seq, String phase, String balanceDisplay, boolean corrupted) {
        boolean active = "ACTIVE".equals(phase);
        int xOffset = (int) ((seq * 15) % 90);
        int targetX = active ? 200 + xOffset : 200;
        int targetY = 140;
        String color = active ? "#10b981" : "#64748b";
        long micros = System.currentTimeMillis() * 1_000L;
        return new CanvasFrameMessage(
                seq, phase, balanceDisplay, targetX, targetY, 140, 80, color, micros, corrupted);
    }

    private void broadcast(CanvasFrameMessage frame) {
        if (sessions.isEmpty()) {
            return;
        }
        for (WebSocketSession session : sessions) {
            if (!session.isOpen()) {
                sessions.remove(session);
                continue;
            }
            sendToSession(session, frame);
        }
    }

    private void sendToSession(WebSocketSession session, CanvasFrameMessage frame) {
        try {
            String json = objectMapper.writeValueAsString(frame);
            synchronized (session) {
                if (session.isOpen()) {
                    session.sendMessage(new TextMessage(json));
                }
            }
        } catch (IOException ex) {
            log.debug("Closing failed WebSocket session {}: {}", session.getId(), ex.getMessage());
            sessions.remove(session);
        }
    }
}
