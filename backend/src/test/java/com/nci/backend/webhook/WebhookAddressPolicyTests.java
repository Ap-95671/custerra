package com.nci.backend.webhook;

import static org.assertj.core.api.Assertions.*;
import java.net.InetAddress;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class WebhookAddressPolicyTests {
    @Test void explicitApprovedOriginAndPublicAddressPolicy() throws Exception {
        var settings=new WebhookSettings(true,false,"hooks.example.org",Base64.getEncoder().encodeToString(new byte[32]));
        assertThat(settings.destination("https://hooks.example.org/events").getHost()).isEqualTo("hooks.example.org");
        for (String url : new String[]{"http://hooks.example.org/events","https://unknown.example.org/events",
                "https://hooks.example.org:8443/events","https://hooks.example.org/events?token=test",
                "https://hooks.example.org/events#section","https://hooks.example.org/a/../events"}) {
            assertThatThrownBy(()->settings.destination(url)).isInstanceOf(ResponseStatusException.class);
        }
        for (String address : new String[]{"127.0.0.1","10.0.0.4","169.254.0.10","100.64.0.1","::1","fc00::1","2001:db8::1"}) {
            assertThat(WebhookTransport.permitted(InetAddress.getByName(address))).as(address).isFalse();
        }
        assertThat(WebhookTransport.permitted(InetAddress.getByName("1.1.1.1"))).isTrue();
    }
}
