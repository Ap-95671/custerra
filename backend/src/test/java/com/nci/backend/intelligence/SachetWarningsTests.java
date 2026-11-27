package com.nci.backend.intelligence;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class SachetWarningsTests {
    private static final Instant START = Instant.parse("2026-11-25T10:03:00Z");
    private static String rss() {
        return "<rss><channel><item><guid>123</guid><link>" + SachetWarnings.CAP + "123</link></item></channel></rss>";
    }
    private static String cap() {
        return """
                <alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
                <identifier>fixture-A</identifier><sender>fixture.example</sender><sent>2026-11-25T15:00:00+05:30</sent>
                <status>Actual</status><msgType>Alert</msgType><scope>Public</scope>
                <info><language>en-IN</language><event>Flood Warning</event><headline>Fixture flood bulletin</headline>
                <severity>Extreme</severity><effective>2026-11-25T15:00:00+05:30</effective>
                <expires>2026-11-25T16:30:00+05:30</expires><instruction>Fixture only.</instruction>
                <area><areaDesc>Fixture region</areaDesc><polygon>20,70 20,71 21,71 21,70 20,70</polygon></area>
                </info></alert>
                """;
    }

    @Test void performsConditionalRequestsAndKeepsOriginalSourceTimesAndPolygons() {
        var builder = RestClient.builder();
        var upstream = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        upstream.expect(requestTo(SachetWarnings.RSS)).andRespond(withSuccess(rss(),MediaType.APPLICATION_XML).header(HttpHeaders.ETAG, "\"index\""));
        upstream.expect(requestTo(SachetWarnings.CAP + "123")).andRespond(withSuccess(cap(),MediaType.APPLICATION_XML).header(HttpHeaders.ETAG, "\"doc\""));
        upstream.expect(requestTo(SachetWarnings.RSS)).andExpect(header(HttpHeaders.IF_NONE_MATCH,"\"index\"")).andRespond(withStatus(HttpStatus.NOT_MODIFIED));
        upstream.expect(requestTo(SachetWarnings.CAP + "123")).andExpect(header(HttpHeaders.IF_NONE_MATCH,"\"doc\"")).andRespond(withStatus(HttpStatus.NOT_MODIFIED));
        var clock = new TestClock();
        var adapter = new SachetWarnings(builder.build(), clock, new ObjectMapper(), new SpatialGeometry(), true);
        var result = adapter.fetch();
        assertThat(result.items()).singleElement().satisfies(event -> {
            assertThat(event.source()).isEqualTo("SACHET");
            assertThat(event.issuedAt()).isEqualTo("2026-11-25T09:30:00Z");
            assertThat(event.attributes().get("instruction")).isEqualTo("Fixture only.");
            assertThat(event.geometry().coordinates().get(0).get(0).get(0).asDouble()).isEqualTo(70);
        });
        assertThat(adapter.fetch()).isSameAs(result);
        clock.now = clock.now.plusSeconds(300);
        assertThat(adapter.fetch().items().getFirst().retrievedAt()).isEqualTo(clock.now);
        upstream.verify();
    }

    @Test void requiresPublicCapAndDoesNotResolveXmlEntities() {
        var builder = RestClient.builder();
        var upstream = MockRestServiceServer.bindTo(builder).build();
        var io = new SachetWarnings(builder.build(), new TestClock(), new ObjectMapper(), new SpatialGeometry(), false);
        assertThat(io.fetch().coverageStatus()).isEqualTo("UNAVAILABLE");
        upstream.verify();
        var uri = URI.create(SachetWarnings.CAP + "123");
        assertThat(io.parseCap(cap().replace("<scope>Public","<scope>Private").getBytes(StandardCharsets.UTF_8),uri,START)).isEmpty();
        assertThatThrownBy(() -> io.parseCap(("<!DOCTYPE alert [<!ENTITY rejected 'synthetic'>]>" + cap()).getBytes(StandardCharsets.UTF_8),uri,START))
                .isInstanceOf(com.nci.backend.provider.ProviderException.class);
    }

    private static class TestClock extends Clock {
        Instant now = START;
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return this; }
        public Instant instant() { return now; }
    }
}
