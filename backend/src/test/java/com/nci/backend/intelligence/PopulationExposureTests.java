package com.nci.backend.intelligence;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;

class PopulationExposureTests {
    @Test void matchesAnIndependentRasterioWindowInThePublishedKathmanduGrid() throws Exception {
        var service = new PopulationExposure(new SpatialGeometry());
        var report = service.evaluate(shape("""
                [[[85.30208300685449,27.697083424181134],[85.33541634005547,27.697083424181134],
                [85.33541634005547,27.73041675737894],[85.30208300685449,27.73041675737894],
                [85.30208300685449,27.697083424181134]]]
                """));
        assertThat(report.mappedCells()).isEqualTo(16);
        assertThat(report.missingCells()).isZero();
        assertThat(report.estimatedPeople()).isCloseTo(792453.0271606445,within(0.04));
        assertThat(report.mappedAreaKm2()).isBetween(12d,13d);
        assertThat(report.extendsBeyondGrid()).isFalse();
        assertThat(report.classification()).isEqualTo("POTENTIAL_EXPOSURE");
        var unavailable = service.evaluate(shape("[[[-5,1],[-4,1],[-4,2],[-5,2],[-5,1]]]"));
        assertThat(unavailable.coverage()).isEqualTo("OUTSIDE_DATASET");
        assertThat(unavailable.estimatedPeople()).isNull();
    }

    @Test void rasterCellCentersRespectHolesAndMaskedData() {
        var service = new PopulationExposure(new SpatialGeometry(),new PopulationExposure.Grid(
                3,3,0,3,1,1,new float[] {1,2,3,4,100,-1,6,7,8}));
        var report = service.evaluate(shape("""
                [[[0,0],[3,0],[3,3],[0,3],[0,0]],[[1,1],[1,2],[2,2],[2,1],[1,1]]]
                """));
        assertThat(report.estimatedPeople()).isEqualTo(31);
        assertThat(report.mappedCells()).isEqualTo(7);
        assertThat(report.missingCells()).isEqualTo(1);
        assertThat(report.coverage()).isEqualTo("PARTIAL");
    }

    private static IntelligenceEvent.Shape shape(String points) {
        return new IntelligenceEvent.Shape("Polygon",JsonMapper.builder().build().readTree(points));
    }
}
