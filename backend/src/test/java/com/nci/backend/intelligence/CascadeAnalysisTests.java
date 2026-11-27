package com.nci.backend.intelligence;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import static org.assertj.core.api.Assertions.*;

class CascadeAnalysisTests {
    @Test void relatesOnlyKnownOverlappingAndTimelyReportsAndKeepsPhysicalMechanismSeparate() throws Exception {
        var fixture = new IntelligenceTests();
        var anchor = fixture.parser().parseNws(fixture.json.readTree(
                fixture.nws("", "{\"type\":\"Polygon\",\"coordinates\":[[[0,0],[2,0],[2,2],[0,2],[0,0]]]}").replace("Flood Warning","Heavy Rain Warning")),
                IntelligenceTests.NOW).items().getFirst();
        var related = fixture.parser().parseNws(fixture.json.readTree(
                fixture.nws("", "{\"type\":\"Polygon\",\"coordinates\":[[[1,1],[3,1],[3,3],[1,3],[1,1]]]}").replace("/fixture","/later")
                        .replace("T10:00:00Z","T10:30:00Z")),IntelligenceTests.NOW).items().getFirst();
        var far = fixture.parser().parseNws(fixture.json.readTree(
                fixture.nws("", "{\"type\":\"Polygon\",\"coordinates\":[[[10,10],[12,10],[12,12],[10,12],[10,10]]]}").replace("/fixture","/far")
                        .replace("T10:00:00Z","T10:30:00Z")),IntelligenceTests.NOW).items().getFirst();
        var engine = new CascadeAnalysis(null, fixture.spatial, fixture.clock, fixture.json, new ClassPathResource("cascade-mechanisms.json"));
        var findings = engine.match(anchor,List.of(anchor,related,far),IntelligenceTests.NOW).mechanisms();
        assertThat(findings).hasSize(2);
        assertThat(findings.getFirst().assessment()).isEqualTo("OVERLAPPING_REPORTS");
        assertThat(findings.getFirst().related()).extracting(CascadeAnalysis.Related::url).containsExactly(related.sourceUrl());
        assertThat(findings.getLast().assessment()).isEqualTo("MECHANISM_ONLY");
        assertThat(engine.match(anchor.withStatus("CANCELLED"),List.of(related),IntelligenceTests.NOW).mechanisms()).isEmpty();
        assertThat(engine.match(anchor,List.of(related),Instant.parse("2026-11-05T12:00:00Z")).mechanisms()).isEmpty();
    }
}
