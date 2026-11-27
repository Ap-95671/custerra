package com.nci.backend.webhook;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

@Component
class WebhookCrypto {
    private final SecureRandom random = new SecureRandom();
    private final WebhookSettings settings;

    WebhookCrypto(WebhookSettings settings) { this.settings = settings; }

    String token() { return Base64.getUrlEncoder().withoutPadding().encodeToString(random.generateSeed(32)); }

    byte[] digest(byte[] body) {
        try { return MessageDigest.getInstance("SHA-256").digest(body); }
        catch (GeneralSecurityException unavailable) { throw new IllegalStateException(unavailable); }
    }

    byte[] wrap(UUID tenant, UUID endpoint, int version, String secret) {
        byte[] nonce = new byte[12];
        random.nextBytes(nonce);
        byte[] encrypted = transform(Cipher.ENCRYPT_MODE, tenant, endpoint, version, nonce, Ascii(secret));
        return ByteBuffer.allocate(nonce.length+encrypted.length).put(nonce).put(encrypted).array();
    }

    String unwrap(UUID tenant, UUID endpoint, int version, byte[] container) {
        var input = ByteBuffer.wrap(container);
        byte[] nonce = new byte[12], ciphertext = new byte[container.length - 12];
        input.get(nonce).get(ciphertext);
        return new String(transform(Cipher.DECRYPT_MODE, tenant, endpoint, version, nonce, ciphertext),StandardCharsets.US_ASCII);
    }

    private byte[] transform(int mode, UUID tenant, UUID endpoint, int version, byte[] nonce, byte[] value) {
        try {
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode,new SecretKeySpec(settings.wrappingKey(),"AES"),new GCMParameterSpec(128,nonce));
            cipher.updateAAD(Ascii(tenant.toString()+"."+endpoint+"."+version));
            return cipher.doFinal(value);
        } catch (GeneralSecurityException invalid) { throw new IllegalStateException("Webhook secret cannot be accessed"); }
    }

    static String sign(String secret, Instant at, UUID delivery, int version, byte[] body) {
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(Base64.getUrlDecoder().decode(secret), "HmacSHA256"));
            mac.update(Ascii("v1."+at.getEpochSecond()+"."+delivery+"."+version+"."));
            return "v1="+HexFormat.of().formatHex(mac.doFinal(body));
        } catch (GeneralSecurityException invalid) { throw new IllegalStateException("Webhook signature unavailable"); }
    }

    private static byte[] Ascii(String text) { return text.getBytes(StandardCharsets.US_ASCII); }
}
