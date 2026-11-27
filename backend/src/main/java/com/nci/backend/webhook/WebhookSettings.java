package com.nci.backend.webhook;

import java.net.URI;
import java.util.Arrays;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class WebhookSettings {
    private final boolean enabled;
    private final boolean polling;
    private final Set<String> hosts;
    private final byte[] wrappingKey;

    WebhookSettings(@Value("${CUSTERRA_WEBHOOK_ENABLED:false}") boolean enabled,
                    @Value("${CUSTERRA_WEBHOOK_POLLING:true}") boolean polling,
                    @Value("${CUSTERRA_WEBHOOK_HOSTS:}") String hosts,
                    @Value("${CUSTERRA_WEBHOOK_MASTER_KEY:}") String masterKey) {
        this.enabled = enabled;
        this.polling = polling;
        this.hosts = Arrays.stream(hosts.split(",")).map(String::strip)
            .filter(host -> !host.isBlank()).collect(Collectors.toUnmodifiableSet());
        if (this.hosts.stream().anyMatch(host -> !validHostname(host)))
            throw new IllegalArgumentException("Invalid webhook hostname configuration");
        if (masterKey.isBlank()) wrappingKey = null;
        else {
            try { wrappingKey = Base64.getDecoder().decode(masterKey); }
            catch (IllegalArgumentException invalid) { throw new IllegalArgumentException("Invalid webhook wrapping key"); }
            if (wrappingKey.length != 32) throw new IllegalArgumentException("Invalid webhook wrapping key length");
        }
        if (enabled && (wrappingKey == null || this.hosts.isEmpty()))
            throw new IllegalArgumentException("Webhook delivery requires a wrapping key and approved hosts");
    }

    boolean enabled() { return enabled; }
    boolean polling() { return enabled && polling; }
    byte[] wrappingKey() { return wrappingKey == null ? null : wrappingKey.clone(); }
    boolean approved(String name) { return enabled && hosts.contains(name); }

    URI destination(String input) {
        if (!enabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Webhook delivery is disabled");
        try {
            URI target = URI.create(input);
            String host = target.getHost();
            String path = target.getRawPath();
            if (input.length() > 400 || host == null || !validHostname(host) || !approved(host)
                || !"https".equals(target.getScheme()) || target.getPort() != -1 || !host.equals(target.getRawAuthority())
                || target.getRawQuery() != null || target.getRawFragment() != null
                || path == null || !path.matches("/[A-Za-z0-9._~/-]*") || path.contains("//")
                || !target.equals(target.normalize()) || path.startsWith("/.well-known/custerra-webhook/")) throw new IllegalArgumentException();
            return target;
        } catch (IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an approved HTTPS hostname and endpoint path");
        }
    }

    private static boolean validHostname(String host) {
        return host.length() <= 253 && host.equals(host.toLowerCase(Locale.ROOT))
            && host.matches("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?");
    }
}
