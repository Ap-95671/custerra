package com.nci.backend.intelligence;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.*;

class NwsZoneIndexTests {
    @TempDir Path directory;

    @Test void diskRowsAreValidatedOnceAndAnInPlaceChangeCannotChangeTheEvidence() throws Exception {
        var fixture = new IntelligenceTests();
        var catalog = directory.resolve("zones.ndjson");
        String reference = "forecast/MDZ013";
        var record = fixture.json.createObjectNode().put("key", reference);
        record.set("geometry", fixture.json.readTree("""
            {"type":"Polygon","coordinates":[[[-77,38],[-76,38],[-76,39],[-77,39],[-77,38]]]}
            """));
        String row = record.toString();
        Files.writeString(catalog, row); // Last NDJSON row without a newline.
        var index = new NwsZoneIndex(fixture.json,fixture.spatial,catalog.toString());
        try {
            var notice = fixture.parser().parseNws(fixture.json.readTree(fixture.nws(
                ",\"affectedZones\":[\"https://api.weather.gov/zones/"+reference+"\"]", "null")),IntelligenceTests.NOW).items().getFirst();
            assertThat(index.new Location(38.5,-76.5,25).match(notice).intersects()).isTrue();
            Files.writeString(catalog, row.replace("-76", "-75"));
            assertThat(index.new Location(38.5,-76.5,25).match(notice).method()).isEqualTo("NWS_ZONE_COVERAGE_UNAVAILABLE");
        } finally { index.close(); }
    }

    @Test void matchesOfficialZoneIdAndTypeWithoutTreatingOtherGeographyAsEvidence() throws Exception {
        var fixture = new IntelligenceTests();
        var catalog = directory.resolve("zones.ndjson");
        String zoneReference = "forecast/MDZ013";
        var record = fixture.json.createObjectNode().put("key", zoneReference);
        record.set("geometry", fixture.json.readTree("""
                {"type":"Polygon","coordinates":[[[-77,38],[-76,38],[-76,39],[-77,39],[-77,38]]]}
                """));
        Files.writeString(catalog, record + "\n");
        var index = new NwsZoneIndex(new ObjectMapper(),fixture.spatial,catalog.toString());
        var event = fixture.parser().parseNws(fixture.json.readTree(fixture.nws(
                ",\"affectedZones\":[\"https://api.weather.gov/zones/forecast/MDZ013\",\"https://wrong.example/zones/forecast/MDZ014\"]",
                "null")),IntelligenceTests.NOW).items().getFirst();
        assertThat(event.attributes().get("zoneKeys")).isEqualTo(zoneReference);
        var service = new IntelligenceService(fixture.parser(), fixture.spatial, fixture.clock, index, null);
        var sources = List.of(new IntelligenceFeed.Snapshot("NWS", IntelligenceTests.NOW, "PARTIAL", List.of(event), List.of()));
        assertThat(service.nearby(sources,38.5,-76.5,20,7).items()).singleElement().satisfies(
                item -> assertThat(item.spatial().method()).isEqualTo("NWS_PUBLISHED_ZONE_BOUNDARY"));
        assertThat(service.nearby(sources,40,-76.5,20,7).items()).isEmpty();
        assertThat(event.geometry()).isNull();
    }
}
