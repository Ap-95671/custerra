package com.nci.backend.intelligence;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class CascadeAnalysis {
    enum Trigger { HEAVY_RAIN, EARTHQUAKE, OFFSHORE_EARTHQUAKE, WILDFIRE_OBSERVATION, TROPICAL_CYCLONE }
    private static final Set<String> CYCLONES = Set.of("CYCLONE","HURRICANE","TYPHOON");
    private static final Set<String> OFFICIAL_SOURCES = Set.of("NWS","SACHET");
    public record Rule(Trigger kind, String consequence, String title, String condition, String reference,
                       int primaryHours, int pairHours) {}
    public record Related(String title, String source, Instant issuedAt, String url) {}
    public record Finding(String title, String mechanism, String reference, String assessment, List<Related> related) {}
    public record Result(String title, String source, Instant issuedAt, Instant assessedAt, List<Finding> mechanisms) {}

    private final IntelligenceService intelligence;
    private final SpatialGeometry spatial;
    private final Clock clock;
    private final List<Rule> rules;

    @Autowired
    public CascadeAnalysis(IntelligenceService intelligence, SpatialGeometry spatial, Clock clock, ObjectMapper json,
            @Value("${CASCADE_MECHANISMS:classpath:cascade-mechanisms.json}") Resource configuration) throws IOException {
        this(intelligence,spatial,clock,loadRules(json,configuration));
    }

    CascadeAnalysis(IntelligenceService intelligence, SpatialGeometry spatial, Clock clock, List<Rule> rules) {
        this.intelligence = intelligence; this.spatial = spatial; this.clock = clock; this.rules = List.copyOf(rules);
    }

    private static List<Rule> loadRules(ObjectMapper json,Resource config) throws IOException {
        try (InputStream input = config.getInputStream()) {
            byte[] bytes = input.readNBytes(32_001);
            if (bytes.length > 32_000) throw new IllegalArgumentException("Cascade mechanisms file is too large.");
            var rules = List.of(json.readValue(bytes,Rule[].class));
            if (rules.isEmpty() || rules.size()>30 || rules.stream().anyMatch(rule -> rule.kind()==null || rule.title()==null
                    || rule.condition()==null || IntelligenceFeed.safeUrl(rule.reference())==null
                    || !Set.of("FLOOD","LANDSLIDE","TSUNAMI","STORM_SURGE").contains(rule.consequence())
                    || rule.primaryHours()<1 || rule.primaryHours()>720 || rule.pairHours()<1 || rule.pairHours()>720))
                throw new IllegalArgumentException("Invalid cascade mechanisms.");
            return rules;
        }
    }

    public Result assess(String source, String id) {
        var catalog = intelligence.snapshots().stream().flatMap(snapshot -> snapshot.items().stream()).toList();
        var anchor = catalog.stream().filter(event -> source.equals(event.source()) && id.equals(event.id())).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return match(anchor,catalog,clock.instant());
    }

    Result match(IntelligenceEvent anchor, List<IntelligenceEvent> catalog, Instant now) {
        var mechanisms = new ArrayList<Finding>();
        // Current notices and recent curated evidence can provide context. Withdrawn bulletins cannot activate rules.
        if (anchor.issuedAt().isAfter(now) || (OFFICIAL_SOURCES.contains(anchor.source())
                && !"CURRENT".equals(anchor.stateAt(now))))
            return new Result(anchor.title(),anchor.source(),anchor.issuedAt(),now,List.of());
        for (var rule : rules) {
            if (anchor.updatedAt().isBefore(now.minus(Duration.ofHours(rule.primaryHours()))) || !triggers(rule.kind(),anchor)) continue;
            var related = catalog.stream().filter(candidate -> candidate != anchor
                    && (!candidate.id().equals(anchor.id()) || !candidate.source().equals(anchor.source())))
                    .filter(candidate -> eligible(candidate, anchor, rule, now)).limit(200)
                    .filter(candidate -> spatial.overlap(anchor.geometry(), candidate.geometry()))
                    .sorted(Comparator.comparing(IntelligenceEvent::issuedAt)).limit(5)
                    .map(candidate -> new Related(candidate.title(),candidate.source(),candidate.issuedAt(),candidate.sourceUrl())).toList();
            mechanisms.add(new Finding(rule.title(),rule.condition(),rule.reference(),
                    related.isEmpty()?"MECHANISM_ONLY":"OVERLAPPING_REPORTS",related));
        }
        return new Result(anchor.title(),anchor.source(),anchor.issuedAt(),now,List.copyOf(mechanisms));
    }

    private boolean eligible(IntelligenceEvent candidate, IntelligenceEvent anchor, Rule rule, Instant now) {
        if (candidate.issuedAt().isBefore(anchor.issuedAt()) || candidate.issuedAt().isAfter(now)
                || candidate.issuedAt().isAfter(anchor.updatedAt().plus(Duration.ofHours(rule.pairHours())))
                || Set.of("CANCELLED","SUPERSEDED").contains(candidate.stateAt(now))) return false;
        boolean matchingType = "STORM_SURGE".equals(rule.consequence()) ? sourceType(candidate).contains("storm surge")
                : rule.consequence().equals(candidate.hazardType());
        return matchingType;
    }

    private static boolean triggers(Trigger kind, IntelligenceEvent event) {
        return switch(kind) {
            case HEAVY_RAIN -> OFFICIAL_SOURCES.contains(event.source()) && sourceType(event).contains("heavy rain");
            case EARTHQUAKE -> "EARTHQUAKE".equals(event.hazardType()) && !OFFICIAL_SOURCES.contains(event.source());
            case OFFSHORE_EARTHQUAKE -> "EARTHQUAKE".equals(event.hazardType()) && sourceType(event).contains("offshore");
            case WILDFIRE_OBSERVATION -> "EONET".equals(event.source()) && "WILDFIRE".equals(event.hazardType());
            case TROPICAL_CYCLONE -> CYCLONES.contains(event.hazardType())
                    || ("EONET".equals(event.source()) && "SEVERE_WEATHER".equals(event.hazardType())
                        && sourceType(event).matches(".*\\b(hurricane|typhoon|tropical storm|tropical cyclone)\\b.*"));
        };
    }

    private static String sourceType(IntelligenceEvent event) {
        return event.attributes().getOrDefault("event",event.title()).toLowerCase(Locale.ROOT);
    }
}
