package com.nci.backend.intelligence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.nci.backend.hazard.service.GeoDistance;
import com.nci.backend.provider.ProviderException;
import com.nci.backend.route.dto.RoutePoint;
import com.nci.backend.route.service.RouteGeometry;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

class WildfirePerimetersTests {
    private static final Instant NOW = Instant.parse("2026-11-27T10:00:00Z");
    private static final String SQUARE = "[[[-120.02,40],[-119.98,40],[-119.98,40.04],[-120.02,40.04],[-120.02,40]]]";
    private static final String INVALID_RING = "[[[-120.02,40],[-119.98,40],[-119.98,40.04],[-120.02,40.04]]]";

    @Test
    void reusesSnapshotForRouteAndKeepsMappedAndUpdateTimesSeparate() {
        var calls = new AtomicInteger();
        var service = new WildfirePerimeters(new ObjectMapper(), Clock.fixed(NOW, ZoneOffset.UTC), new SpatialGeometry(),
            new RouteGeometry(new GeoDistance()), () -> {
                calls.incrementAndGet();
                return collection(feature(1, "WF", SQUARE), feature(2, "RX", SQUARE), feature(3, "WF", INVALID_RING));
            });
        var map = service.map();
        assertThat(map.coverage()).isEqualTo("PARTIAL");
        assertThat(map.items()).hasSize(1);
        assertThat(map.rejected()).isEqualTo(2);
        assertThat(map.diagnostics().rowsExamined()).isEqualTo(3);
        assertThat(map.diagnostics().rejectionReasons()).containsEntry("INVALID_WILDFIRE_RECORD", 1)
            .containsEntry("COORDINATE_OR_RING_LIMIT", 1);
        assertThat(map.diagnostics().responseSha256()).hasSize(64);
        assertThat(map.items().getFirst().incident().mappedAt()).isEqualTo(NOW.minusSeconds(3600));
        assertThat(map.items().getFirst().incident().sourceUpdatedAt()).isEqualTo(NOW.minusSeconds(600));
        var hit = service.route(List.of(new RoutePoint(40.02, -120.1), new RoutePoint(40.02, -119.9)));
        assertThat(hit.items()).hasSize(1);
        var spatial = hit.items().getFirst().spatial();
        assertThat(spatial.lengthWithinKm()).isBetween(3.4, 3.5);
        assertThat(spatial.segmentIndices()).containsExactly(0);
        var missed = service.route(List.of(new RoutePoint(40.02, 70.0), new RoutePoint(40.02, 70.1)));
        assertThat(missed.items()).isEmpty();
        assertThat(missed.coverage()).isEqualTo("PARTIAL");
        assertThat(calls).hasValue(1);
    }

    @Test
    void repairsExactZeroWidthBacktracksButRejectsAmbiguousCrossingsAndWrongCrs() {
        String spike = "[[[-120.02,40],[-119.98,40],[-119.97,39.99],[-119.98,40],[-119.98,40.04],[-120.02,40.04],[-120.02,40]]]";
        String bowTie = "[[[-120.02,40],[-119.98,40.04],[-119.98,40],[-120.02,40.04],[-120.02,40]]]";
        var json = new ObjectMapper();
        var service = new WildfirePerimeters(json, Clock.fixed(NOW, ZoneOffset.UTC), new SpatialGeometry(),
            new RouteGeometry(new GeoDistance()), () -> collection(feature(1, "WF", spike), feature(2, "WF", bowTie)));
        var map = service.map();
        assertThat(map.items()).hasSize(1);
        assertThat(map.items().getFirst().geometry().coordinates()).isEqualTo(json.readTree(SQUARE));
        assertThat(map.items().getFirst().incident().geometryProcessing()).isEqualTo("EXACT_ZERO_WIDTH_BACKTRACK_REMOVED");
        assertThat(map.diagnostics().repaired()).isEqualTo(1);
        assertThat(map.diagnostics().rejectionReasons()).containsOnlyKeys("SELF_INTERSECTION");
        var mismatch = new WildfirePerimeters(json, Clock.fixed(NOW, ZoneOffset.UTC), new SpatialGeometry(),
            new RouteGeometry(new GeoDistance()), () -> """
                {"type":"FeatureCollection","crs":{"type":"name","properties":{"name":"EPSG:3857"}},"features":[]}
                """.getBytes(StandardCharsets.UTF_8));
        assertThat(mismatch.map().coverage()).isEqualTo("UNAVAILABLE");
        assertThat(mismatch.map().sourceIssue()).isEqualTo("UNSUPPORTED_CRS");
    }

    @Test
    void admitsManyDisjointFragmentsWithBoundedCoordinates() {
        var json = new ObjectMapper();
        var shape = json.createObjectNode().put("type", "MultiPolygon");
        var polygons = shape.putArray("coordinates");
        for (int index = 0; index < 403; index++) {
            double west = -120 + index * .002, east = west + .001;
            var ring = polygons.addArray().addArray();
            ring.addArray().add(west).add(40);
            ring.addArray().add(east).add(40);
            ring.addArray().add(east).add(40.001);
            ring.addArray().add(west).add(40.001);
            ring.addArray().add(west).add(40);
        }
        var normalizer = new WildfireBoundary(json, new SpatialGeometry());
        var accepted = normalizer.normalize(shape);
        assertThat(accepted.geometry().getNumGeometries()).isEqualTo(403);
        assertThat(accepted.geometry().getArea()).isCloseTo(0.000403, within(1e-10));
        while (polygons.size() < 513) polygons.add(polygons.get(0));
        assertThatThrownBy(() -> normalizer.normalize(shape)).hasMessage("COMPONENT_LIMIT");
    }

    @Test
    void dropsAnExactlyCollinearComponentOnlyWhenItLeavesAValidArea() {
        var json = new ObjectMapper();
        var shape = json.createObjectNode().put("type", "MultiPolygon");
        var parts = shape.putArray("coordinates");
        parts.add(json.readTree(SQUARE));
        parts.add(json.readTree("[[[-118,40],[-118,40],[-118,40],[-118,40]]]"));
        var accepted = new WildfireBoundary(json, new SpatialGeometry()).normalize(shape);
        assertThat(accepted.method()).isEqualTo("EXACT_COLLINEAR_RINGS_REMOVED");
        assertThat(accepted.geometry().getArea()).isCloseTo(.0016,within(1e-10));
        assertThat(accepted.geometry().getNumGeometries()).isEqualTo(1);
    }

    @Test
    void onlyUsesFinerSourceGeometryForTheSamePublishedRevision() {
        String bowTie = "[[[-120.02,40],[-119.98,40.04],[-119.98,40],[-120.02,40.04],[-120.02,40]]]";
        var service = new WildfirePerimeters(new ObjectMapper(), Clock.fixed(NOW, ZoneOffset.UTC), new SpatialGeometry(),
            new RouteGeometry(new GeoDistance()), () -> collection(feature(1,"WF",bowTie),feature(2,"WF",bowTie)), ids -> {
                assertThat(ids).containsExactly(1L,2L);
                String changed = feature(2,"WF",SQUARE).replace(Long.toString(NOW.minusSeconds(600).toEpochMilli()),Long.toString(NOW.toEpochMilli()));
                return collection(feature(1,"WF",SQUARE),changed);
            });
        var report = service.map();
        assertThat(report.items()).hasSize(1);
        assertThat(report.items().getFirst().incident().finerSource()).isTrue();
        assertThat(report.diagnostics().finerSourceRows()).isEqualTo(1);
        assertThat(report.diagnostics().finerResponseSha256()).hasSize(64);
        assertThat(report.diagnostics().rejectionReasons()).containsExactlyEntriesOf(java.util.Map.of("SELF_INTERSECTION",1));
    }

    @Test
    void keepsStaleResultsAfterFailureThenStopsServingExpiredSnapshot() {
        var clock = new MutableClock();
        var attempts = new AtomicInteger();
        var service = new WildfirePerimeters(new ObjectMapper(), clock, new SpatialGeometry(), new RouteGeometry(new GeoDistance()), () -> {
            if (attempts.incrementAndGet() == 1) return collection(feature(1, "WF", SQUARE));
            throw new ProviderException(false);
        });
        assertThat(service.map().coverage()).isEqualTo("PARTIAL");
        clock.now = NOW.plus(Duration.ofMinutes(5));
        assertThat(service.map().coverage()).isEqualTo("STALE");
        assertThat(service.map().retrievedAt()).isEqualTo(NOW);
        assertThat(attempts).hasValue(2);
        clock.now = NOW.plus(Duration.ofHours(1));
        assertThat(service.map().coverage()).isEqualTo("UNAVAILABLE");
        assertThat(service.map().items()).isEmpty();
        assertThat(attempts).hasValue(3);
    }

    @Test
    void excludesInvalidCoverageAndRejectsUnboundedRoutesWithoutFetching() {
        var calls = new AtomicInteger();
        var service = new WildfirePerimeters(new ObjectMapper(), Clock.fixed(NOW, ZoneOffset.UTC), new SpatialGeometry(),
            new RouteGeometry(new GeoDistance()), () -> {
                calls.incrementAndGet();
                return collection(feature(1, "WF", INVALID_RING));
            });
        assertThatThrownBy(() -> service.route(List.of(new RoutePoint(40., -120.), new RoutePoint(40., -60.))))
            .isInstanceOf(ResponseStatusException.class);
        assertThat(calls).hasValue(0);
        assertThat(service.map().coverage()).isEqualTo("UNAVAILABLE");
    }

    private static byte[] collection(String... features) {
        return ("{\"type\":\"FeatureCollection\",\"features\":[" + String.join(",", features) + "]}").getBytes(StandardCharsets.UTF_8);
    }

    private static String feature(int id, String type, String rings) {
        return """
            {"type":"Feature","properties":{"OBJECTID":%d,"poly_IncidentName":"Synthetic mapped fire", "poly_DateCurrent":%d,
             "poly_PolygonDateTime":%d,"poly_GISAcres":125,"attr_IncidentTypeCategory":"%s"},
             "geometry":{"type":"Polygon","coordinates":%s}}
            """.formatted(id, NOW.minusSeconds(600).toEpochMilli(), NOW.minusSeconds(3600).toEpochMilli(), type, rings);
    }

    private static final class MutableClock extends Clock {
        private Instant now = NOW;
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return Clock.fixed(now, zone); }
        public Instant instant() { return now; }
    }
}
