package com.frugal.automation;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class HmacSha512Signer {

    private static final String ALGORITHM = "HmacSHA512";

    private HmacSha512Signer() {}

    public static String sign(String secret, String rawBody, String microsecondTimestamp, String salt) {
        String material = rawBody + ":" + microsecondTimestamp + ":" + salt;
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), ALGORITHM));
            byte[] digest = mac.doFinal(material.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Unable to compute HMAC-SHA512", ex);
        }
    }
}
