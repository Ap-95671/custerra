package com.custerra.sdk;

import java.net.http.HttpHeaders;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import java.util.function.Predicate;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class WebhookVerifier {
    private WebhookVerifier() {}

    /**
     * Authenticate the exact request bytes and atomically record the delivery ID.
     * The receiver's store should retain accepted IDs for at least seven days.
     */
    public static boolean verify(String secret, HttpHeaders headers, byte[] body, Instant now, Predicate<UUID> remember) {
        String timestamp = headers.firstValue("Custerra-Timestamp").orElse("");
        String delivery = headers.firstValue("Custerra-Delivery").orElse("");
        String version = headers.firstValue("Custerra-Key-Version").orElse("");
        String signature = headers.firstValue("Custerra-Signature").orElse("");
        if (body==null || body.length>4096 || secret==null || !secret.matches("[A-Za-z0-9_-]{43}")
            || !timestamp.matches("[0-9]{10}") || Math.abs(Long.parseLong(timestamp)-now.getEpochSecond())>300
            || !delivery.matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
            || !version.matches("[1-9][0-9]{0,9}") || !signature.matches("v1=[0-9a-f]{64}")) return false;
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(Base64.getUrlDecoder().decode(secret),"HmacSHA256"));
            mac.update(("v1."+timestamp+"."+delivery+"."+version+".").getBytes(StandardCharsets.US_ASCII));
            var supplied = HexFormat.of().parseHex(signature.substring(3));
            return MessageDigest.isEqual(mac.doFinal(body),supplied) && remember.test(UUID.fromString(delivery));
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException("HMAC-SHA256 is unavailable",failure);
        }
    }
}
