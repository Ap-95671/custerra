package com.nci.backend.intelligence;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.regex.Pattern;

import org.locationtech.jts.geom.Geometry;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Indexes an operator-installed copy of published NWS boundaries. No user coordinates leave Custerra. */
@Component
public class NwsZoneIndex {
    private static final Pattern SOURCE_ZONE = Pattern.compile("https://api\\.weather\\.gov/zones/((?:county|forecast|fire|coastal|offshore)/[A-Z]{2}[CZ][0-9]{3})");
    private static final Pattern ZONE = Pattern.compile("(?:county|forecast|fire|coastal|offshore)/[A-Z]{2}[CZ][0-9]{3}");
    private static final long MAX_FILE = 192_000_000L;
    private final Map<String, Geometry> zones;
    private final SpatialGeometry spatial;

    public NwsZoneIndex(ObjectMapper json, SpatialGeometry spatial, @Value("${NWS_ZONE_BOUNDARIES_FILE:}") String file) {
        this.spatial = spatial;
        zones = file.isBlank() ? Map.of() : read(json, Path.of(file));
    }

    static String keys(JsonNode refs) {
        if (refs == null || !refs.isArray()) return "";
        var accepted = new LinkedHashSet<String>();
        for (var ref : refs) {
            if (accepted.size() >= 500) break;
            var match = SOURCE_ZONE.matcher(ref.asText(""));
            if (match.matches()) accepted.add(match.group(1));
        }
        return String.join(",", accepted);
    }

    private Map<String, Geometry> read(ObjectMapper json, Path path) {
        var accepted = new HashMap<String, Geometry>();
        int omitted = 0;
        try {
            if (Files.size(path) > MAX_FILE) throw new IOException();
            try (BufferedReader input = Files.newBufferedReader(path)) {
                String row;
                int rows = 0;
                while ((row = input.readLine()) != null) {
                    if (++rows > 20_000 || row.length() > 8_000_000) throw new IOException();
                    try {
                        var feature = json.readTree(row);
                        var key = feature.path("key").asText();
                        var shape = feature.path("geometry");
                        if (!ZONE.matcher(key).matches() || !Set.of("Polygon","MultiPolygon").contains(shape.path("type").asText()))
                            throw new IllegalArgumentException();
                        var parsed = spatial.nwsBoundary(new IntelligenceEvent.Shape(shape.path("type").asText(), shape.get("coordinates")));
                        if (accepted.putIfAbsent(key, parsed) != null) throw new IOException();
                    } catch (RuntimeException unsupported) { omitted++; }
                }
            }
        } catch (IOException | RuntimeException error) {
            LoggerFactory.getLogger(NwsZoneIndex.class).warn("NWS zone boundary catalog unavailable");
            return Map.of();
        }
        LoggerFactory.getLogger(NwsZoneIndex.class).info("NWS zone boundaries loaded={} unsupported={}", accepted.size(), omitted);
        return Map.copyOf(accepted);
    }

    public boolean available() { return !zones.isEmpty(); }

    /** Reuses the geometry comparison for each unique zone in a single location assessment. */
    final class Location {
        private final Map<String, SpatialGeometry.LocationMatch> results = new HashMap<>();
        private final double latitude;
        private final double longitude;
        private final double radiusKm;
        Location(double latitude, double longitude, double radiusKm) {
            this.latitude = latitude;
            this.longitude = longitude;
            this.radiusKm = radiusKm;
        }
        SpatialGeometry.LocationMatch match(IntelligenceEvent event) {
            var best = new SpatialGeometry.LocationMatch(null, null, "NWS_ZONE_COVERAGE_UNAVAILABLE");
            if (zones.isEmpty()) return best;
            var keys = event.attributes().getOrDefault("zoneKeys", "");
            if (keys.isEmpty()) return best;
            for (String key : keys.split(",")) {
                var boundary = zones.get(key);
                if (boundary == null) continue;
                double degrees = radiusKm / 110.0;
                var envelope = boundary.getEnvelopeInternal();
                if (latitude + degrees < envelope.getMinY() || latitude - degrees > envelope.getMaxY()) continue;
                if (results.size() >= 3000 && !results.containsKey(key)) continue;
                var candidate = results.computeIfAbsent(key, ignored -> spatial.locationGeometry(boundary, latitude, longitude));
                if (candidate.distanceKm() != null && (best.distanceKm() == null || candidate.distanceKm() < best.distanceKm())) {
                    best = new SpatialGeometry.LocationMatch(candidate.intersects(), candidate.distanceKm(), "NWS_PUBLISHED_ZONE_BOUNDARY");
                    if (Boolean.TRUE.equals(best.intersects())) return best;
                }
            }
            return best;
        }
    }
}
