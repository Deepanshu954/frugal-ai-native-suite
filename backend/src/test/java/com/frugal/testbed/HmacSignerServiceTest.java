package com.frugal.testbed;

import static org.assertj.core.api.Assertions.assertThat;

import com.frugal.testbed.modules.replay.HmacSignerService;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class HmacSignerServiceTest {

    private static final String SECRET = "unit-test-hmac-sha512-secret-key-2026";
    private HmacSignerService signer;

    @BeforeEach
    void setUp() {
        signer = new HmacSignerService(SECRET);
    }

    @Test
    void computeMacIsDeterministicAndMatchesRfc2104HmacSha512Hex() throws Exception {
        String rawBody = "{\"amount\":199.95,\"currency\":\"USD\",\"description\":\"Payment\"}";
        String timestampMicros = "1733900000123456";
        String salt = "a1b2c3d4e5f60708";

        String first = signer.computeMac(rawBody, timestampMicros, salt);
        String second = signer.computeMac(rawBody, timestampMicros, salt);

        Mac referenceMac = Mac.getInstance("HmacSHA512");
        referenceMac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        byte[] expectedBytes = referenceMac.doFinal(
                (rawBody + ":" + timestampMicros + ":" + salt).getBytes(StandardCharsets.UTF_8));
        String expectedHex = HexFormat.of().formatHex(expectedBytes);

        assertThat(first)
                .isEqualTo(second)
                .isEqualTo(expectedHex)
                .hasSize(128)
                .matches("^[0-9a-f]{128}$");
    }

    @Test
    void computeMacDiffersWhenInputsOrSecretDiffer() {
        String rawBody = "{\"amount\":100.00,\"currency\":\"USD\",\"description\":\"Order\"}";
        String ts = "1733900000000000";
        String salt = "0011223344556677";

        String baseline = signer.computeMac(rawBody, ts, salt);
        String differentBody = signer.computeMac("{\"amount\":100.01,\"currency\":\"USD\",\"description\":\"Order\"}", ts, salt);
        String differentTs = signer.computeMac(rawBody, "1733900000000001", salt);
        String differentSalt = signer.computeMac(rawBody, ts, "0011223344556678");
        String differentSecret = new HmacSignerService(SECRET + "-other").computeMac(rawBody, ts, salt);

        assertThat(differentBody).isNotEqualTo(baseline);
        assertThat(differentTs).isNotEqualTo(baseline);
        assertThat(differentSalt).isNotEqualTo(baseline);
        assertThat(differentSecret).isNotEqualTo(baseline);
    }

    @Test
    void verifyMacAcceptsValidSignatureWithCaseOrSurroundingWhitespace() {
        String rawBody = "{\"amount\":42.50,\"currency\":\"EUR\",\"description\":\"Verify\"}";
        String ts = "1733900000999999";
        String salt = "ffeeddccbbaa9988";

        String signature = signer.computeMac(rawBody, ts, salt);

        assertThat(signer.verifyMac(rawBody, ts, salt, signature)).isTrue();
        assertThat(signer.verifyMac(rawBody, ts, salt, "  " + signature.toUpperCase(Locale.ROOT) + " \n")).isTrue();
    }

    @Test
    void verifyMacRejectsNullBlankTamperedOrMismatchedSignatures() {
        String rawBody = "{\"amount\":42.50,\"currency\":\"EUR\",\"description\":\"Verify\"}";
        String ts = "1733900000999999";
        String salt = "ffeeddccbbaa9988";
        String valid = signer.computeMac(rawBody, ts, salt);

        char flipped = valid.charAt(0) == 'a' ? 'b' : 'a';
        String tampered = flipped + valid.substring(1);

        assertThat(signer.verifyMac(rawBody, ts, salt, null)).isFalse();
        assertThat(signer.verifyMac(rawBody, ts, salt, "")).isFalse();
        assertThat(signer.verifyMac(rawBody, ts, salt, "   ")).isFalse();
        assertThat(signer.verifyMac(rawBody, ts, salt, tampered)).isFalse();
        assertThat(signer.verifyMac(rawBody, ts, salt, valid.substring(0, 64))).isFalse();
        assertThat(signer.verifyMac(rawBody + " ", ts, salt, valid)).isFalse();
        assertThat(signer.verifyMac(rawBody, "1733900000999998", salt, valid)).isFalse();
        assertThat(signer.verifyMac(rawBody, ts, "0000000000000000", valid)).isFalse();
    }
}
