package com.frugal.testbed.modules.common;

import org.springframework.http.HttpStatus;

public final class InvalidHmacException extends DomainException {
    public InvalidHmacException(String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_HMAC_OR_NONCE", message);
    }
}
