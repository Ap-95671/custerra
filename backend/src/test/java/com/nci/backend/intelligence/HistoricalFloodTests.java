package com.nci.backend.intelligence;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;

class HistoricalFloodTests {
    private final JsonMapper json = JsonMapper.builder().build();
    private final SpatialGeometry spatial = new SpatialGeometry();
    private final HistoricalFloods archive = new HistoricalFloods(json,spatial,new PopulationExposure(spatial),true);

    HistoricalFloodTests() throws Exception {}

    @Test void archivedTransectMatchesIndependentProjectedIntersection() {
        var route = List.of(point(12.7238,41.9239,"05:05"),point(12.7378,41.9239,"05:25"));
        var morning = archive.route(2182,route);
        assertThat(morning.classification()).isEqualTo("HISTORICAL_MAPPED_EVIDENCE");
        assertThat(morning.segments().getFirst().status()).isEqualTo("MAPPED_INTERSECTION");
        assertThat(morning.segments().getFirst().lengthWithinMetres()).isCloseTo(417.30,within(3.));
        assertThat(archive.route(2184,route).segments().getFirst().status()).isEqualTo("OUTSIDE_SCENE_WINDOW");
        assertThat(archive.detail(2182,json).footprints()).hasSize(93);
        assertThat(archive.detail(2184,json).footprints()).hasSize(37);
        assertThat(archive.detail(2182,json).scene().qualityMaskAvailable()).isFalse();
        assertThat(archive.detail(2182,json).scene().sourceImageryAvailable()).isFalse();
        assertThat(archive.exposure(2182).coverage()).isEqualTo("NO_POPULATION_DATASET");
    }

    @Test void distinguishesNearMissAndCoverageAndRejectsIncompatibleRoute() {
        var near = archive.route(2182,List.of(point(12.735,41.924,"05:05"),point(12.735,41.9241,"05:25")));
        assertThat(near.segments().getFirst().status()).isEqualTo("NEAR_MAPPED_FLOOD");
        assertThat(near.segments().getFirst().closestMappedMetres()).isCloseTo(18.86,within(1.));
        assertThat(archive.route(2182,List.of(point(12.753,41.963,"05:05"),point(12.758,41.963,"05:25")))
                .segments().getFirst().status()).isEqualTo("NO_MAPPED_INTERSECTION");
        assertThat(archive.route(2182,List.of(point(12.83,41.96,"05:05"),point(12.84,41.96,"05:25")))
                .segments().getFirst().status()).isEqualTo("OUTSIDE_NOMINAL_AREA");
        assertThatThrownBy(() -> archive.route(2182,List.of(point(12.735,41.924,"05:25"),point(12.735,41.9241,"05:05"))))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static HistoricalFloods.Waypoint point(double longitude,double latitude,String time) {
        return new HistoricalFloods.Waypoint(longitude,latitude,Instant.parse("2026-01-07T"+time+":00Z"));
    }
}
