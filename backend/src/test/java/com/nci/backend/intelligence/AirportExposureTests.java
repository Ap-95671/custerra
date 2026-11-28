package com.nci.backend.intelligence;

import java.time.Clock;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;

class AirportExposureTests {
    @Test void licensedPointsMatchTheIndependentlyFilteredDelhiSource() throws Exception {
        var json=JsonMapper.builder().build();
        var exposure=new AirportExposure(new SpatialGeometry(),Clock.systemUTC(),json);
        var report=exposure.assess(new IntelligenceEvent.Shape("Polygon",
                json.readTree("[[[77,28.45],[77.35,28.45],[77.35,28.75],[77,28.75],[77,28.45]]]")));
        assertThat(report.matchedRecords()).isEqualTo(2);
        assertThat(report.airports()).extracting(AirportExposure.Airport::id).containsExactlyInAnyOrder("VIDD","VIDP");
        assertThat(report.coverage()).isEqualTo("PARTIAL_INVENTORY");
        assertThat(report.classification()).isEqualTo("POTENTIAL_GEOGRAPHIC_EXPOSURE");
    }
}
