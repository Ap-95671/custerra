package com.nci.backend.intelligence;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PathVariable;

@RestController
@RequestMapping("/api/v1/intelligence/warnings")
public class OfficialWarningController {
    private static final String SOURCE_URL = "https://www.weather.gov/";
    private static final int DISPLAY_LIMIT = 30;

    public record Warning(String title, String authority, String area, String severity, String instruction,
            String language, Instant issuedAt, Instant expiresAt, String sourceUrl) {}

    public record Bulletin(String coverage, Instant retrievedAt, String sourceUrl, boolean truncated,
            List<Warning> warnings) {}

    private final IntelligenceService intelligence;
    private final Clock clock;

    public OfficialWarningController(IntelligenceService intelligence, Clock clock) {
        this.intelligence = intelligence;
        this.clock = clock;
    }

    @GetMapping("/california")
    public ResponseEntity<Bulletin> california() {
        return nws("CA");
    }

    @GetMapping("/nws/{area}")
    public ResponseEntity<Bulletin> nws(@PathVariable String area) {
        return bulletin(intelligence.nwsArea(area), SOURCE_URL);
    }

    @GetMapping("/india")
    public ResponseEntity<Bulletin> india() {
        return bulletin(intelligence.india(), "https://sachet.ndma.gov.in/");
    }

    private ResponseEntity<Bulletin> bulletin(IntelligenceFeed.Snapshot snapshot, String sourceUrl) {
        var now = clock.instant();
        var active = snapshot.items().stream()
                .filter(event -> "CURRENT".equals(event.stateAt(now)) && !event.issuedAt().isAfter(now)
                        && event.expiresAt() != null && !event.areaDescription().isBlank())
                .sorted(Comparator.comparingInt((IntelligenceEvent event) -> severityRank(event.severity())).reversed()
                        .thenComparing(IntelligenceEvent::issuedAt, Comparator.reverseOrder())
                        .thenComparing(IntelligenceEvent::id))
                .limit(DISPLAY_LIMIT + 1L).toList();
        var warnings = active.stream().limit(DISPLAY_LIMIT)
                .map(event -> new Warning(event.title(), event.authority(), event.areaDescription(), event.severity(),
                        event.attributes().getOrDefault("instruction", ""), event.language(), event.issuedAt(),
                        event.expiresAt(), event.sourceUrl())).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Bulletin(snapshot.coverageStatus(),
                snapshot.retrievedAt(), sourceUrl, active.size() > DISPLAY_LIMIT
                        || snapshot.limitations().contains("PAGE_LIMIT_OR_PAGINATION: true"), warnings));
    }

    private static int severityRank(String severity) {
        return switch (severity) {
            case "Extreme" -> 4;
            case "Severe" -> 3;
            case "Moderate" -> 2;
            case "Minor" -> 1;
            default -> 0;
        };
    }
}
