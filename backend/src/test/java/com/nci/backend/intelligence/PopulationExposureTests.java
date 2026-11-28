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

    @Test void selectedBhutanGridMatchesIndependentMaskedRawBlocks() throws Exception {
        var service = new PopulationExposure(new SpatialGeometry());
        assertThat(service.datasets()).extracting(PopulationExposure.Dataset::geography).containsExactly("Nepal", "Bhutan", "India");
        var footprint = shape("[[[89.605,27.437],[89.673,27.437],[89.673,27.523],[89.605,27.523],[89.605,27.437]]]");
        var country = service.evaluate("worldpop-btn-2020",footprint);
        assertThat(country.estimatedPeople()).isCloseTo(14309.459609925747,within(.001));
        assertThat(country.mappedCells()).isEqualTo(38);
        assertThat(country.missingCells()).isEqualTo(61);
        assertThat(country.coverage()).isEqualTo("PARTIAL");
        assertThat(service.evaluate(footprint).coverage()).isEqualTo("OUTSIDE_DATASET");
        assertThatThrownBy(() -> service.evaluate("missing",footprint))
            .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    @Test void indiaApiMatchesTheIndependentNativeRasterioReference() {
        var controller = new PopulationExposureController(new PopulationExposure(new SpatialGeometry()));
        var footprint = shape("[[[77.174,28.59],[77.25,28.59],[77.226,28.658],[77.187,28.645],[77.174,28.59]]]");
        assertThat(controller.datasets(java.util.List.of(77.17,28.59,77.25,28.66)))
                .extracting(PopulationExposure.Dataset::geography).containsExactly("India");
        var report = controller.evaluate(PopulationExposure.INDIA,footprint).getBody();
        assertThat(report.dataset().alpha()).isTrue();
        assertThat(report.dataset().sourceResolutionArcSeconds()).isEqualTo(30);
        assertThat(report.method()).isEqualTo(PopulationExposure.FRACTIONAL);
        assertThat(report.estimatedPeople()).isCloseTo(842026.57,withinPercentage(.21));
        assertThat(report.mappedAreaFraction()).isCloseTo(1,within(1e-5));
        assertThat(report.maskedAreaKm2()).isZero();
    }

    @Test void partialCellsAndDifferentModelsAreReportedSeparately() {
        var controller = new PopulationExposureController(new PopulationExposure(new SpatialGeometry()));
        var footprint = shape("[[[84.815,26.958],[84.923,26.961],[84.914,27.078],[84.825,27.071],[84.815,26.958]]]");
        var result = controller.compare(new PopulationExposureController.ComparisonRequest(footprint,null)).getBody();
        assertThat(result.aggregation()).isEqualTo("PER_DATASET");
        assertThat(result.reports()).extracting(item -> item.dataset().geography()).containsExactly("Nepal","India");
        assertThat(result.reports().get(1).estimatedPeople()).isCloseTo(142020.57,withinPercentage(.1));
        assertThat(result.reports().get(1).mappedAreaFraction()).isCloseTo(.2707,within(.001));
        assertThat(result.reports().get(0).dataset().sourceResolutionArcSeconds()).isEqualTo(3);
    }

    private static IntelligenceEvent.Shape shape(String points) {
        return new IntelligenceEvent.Shape("Polygon",JsonMapper.builder().build().readTree(points));
    }
}
