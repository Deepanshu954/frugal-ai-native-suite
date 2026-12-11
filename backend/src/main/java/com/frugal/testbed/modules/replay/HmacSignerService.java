package com.frugal.testbed.modules.replay;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class HmacSignerService {

    private static final String ALGORITHM = "HmacSHA512";
    private final byte[] secretBytes;

    public HmacSignerService(@Value("${frugal.security.hmac-secret}") String secret) {
        this.secretBytes = secret.getBytes(StandardCharsets.UTF_8);
    }

    public String computeMac(String rawBody, String timestampMicros, String salt) {
        String material = rawBody + ":" + timestampMicros + ":" + salt;
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(secretBytes, ALGORITHM));
            byte[] digest = mac.doFinal(material.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HMAC-SHA512 computation failed", ex);
        }
    }

    public boolean verifyMac(String rawBody, String timestampMicros, String salt, String candidateHex) {
        if (candidateHex == null || candidateHex.isBlank()) {
            return false;
        }
        String expected = computeMac(rawBody, timestampMicros, salt);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                candidateHex.trim().toLowerCase().getBytes(StandardCharsets.UTF_8));
    }
}
