package com.frugal.testbed.modules.common;

import org.springframework.http.HttpStatus;

public sealed abstract class DomainException extends RuntimeException
        permits ResourceNotFoundException, ReplayConflictException, InvalidHmacException {

    private final HttpStatus status;
    private final String errorCode;

    protected DomainException(HttpStatus status, String errorCode, String message) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
