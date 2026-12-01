package com.nci.backend.intelligence;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.mock;

class CycloneAdvisoryTests {
    private final JsonMapper json = JsonMapper.builder().build();
    private final CycloneAdvisories service = new CycloneAdvisories(Clock.systemUTC(),json,new SpatialGeometry(),
            mock(com.nci.backend.operations.ProviderTelemetry.class),false);

    CycloneAdvisoryTests() throws Exception {}

    @Test void realBerylForecastRevisionsReplayWithObservedPositionAndCone() {
        assertThat(service.archive()).extracting(CycloneAdvisories.ArchiveAdvisory::revision).containsExactly("007","008");
        var early = service.archived("al022024","007");
        var late = service.archived("al022024","008");
        assertThat(early.observed().longitude()).isEqualTo(-53.1);
        assertThat(late.observed().longitude()).isEqualTo(-54.9);
        assertThat(early.forecast().getFirst().at()).isEqualTo(Instant.parse("2024-06-30T18:00:00Z"));
        assertThat(early.forecast().getFirst().longitude()).isEqualTo(-55.7);
        assertThat(early.cone().type()).isEqualTo("Polygon");
        assertThat(early.status()).isEqualTo("HISTORICAL_ADVISORY");
        assertThat(service.active().status()).isEqualTo("DISABLED");
    }

    @Test void readsOfficialCurrentSchemaAndDistinguishesAnEmptyFeedFromInvalidInput() throws IOException {
        var retrieved = Instant.parse("2023-08-22T03:05:00Z");
        var example = service.parse(fixture("official-example.json"),retrieved);
        var storm = example.stream().filter(row -> row.storm().id().equals("al062023")).findFirst().orElseThrow();
        assertThat(storm.storm().reportedCenter().longitude()).isEqualTo(-58.4);
        assertThat(storm.track().revision()).isEqualTo("011");
        assertThat(service.parse(fixture("current-empty.json"),retrieved)).isEmpty();
        assertThatThrownBy(() -> service.parse(json.readTree("{}"),retrieved)).isInstanceOf(IllegalArgumentException.class);
    }

    private tools.jackson.databind.JsonNode fixture(String file) throws IOException {
        try (var input = new ClassPathResource("nhc/"+file).getInputStream()) {
            return json.readTree(input);
        }
    }
}
