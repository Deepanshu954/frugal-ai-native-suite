package com.frugal.testbed.modules.common;

import org.springframework.http.HttpStatus;

public final class ReplayConflictException extends DomainException {
    public ReplayConflictException(String message) {
        super(HttpStatus.CONFLICT, "REPLAY_ATTACK_DETECTED", message);
    }
}
