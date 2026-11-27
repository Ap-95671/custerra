package com.nci.backend.intelligence;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.Channels;
import java.nio.channels.FileChannel;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.CRC32C;

import jakarta.annotation.PreDestroy;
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
    private static final int MAX_ROW = 8_000_000;
    private record Zone(long offset, int bytes, long checksum, double south, double north) {}
    private record Catalog(FileChannel file, Map<String, Zone> zones) {}
    private final Catalog catalog;
    private final ObjectMapper json;
    private final SpatialGeometry spatial;

    public NwsZoneIndex(ObjectMapper json, SpatialGeometry spatial, @Value("${NWS_ZONE_BOUNDARIES_FILE:}") String file) {
        this.spatial = spatial;
        this.json = json;
        catalog = file.isBlank() ? null : index(Path.of(file));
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

    private Catalog index(Path path) {
        var accepted = new HashMap<String, Zone>();
        FileChannel file = null;
        int omitted = 0, rows = 0, value;
        long offset = 0;
        try {
            file = FileChannel.open(path, StandardOpenOption.READ);
            long size = file.size();
            if (size > MAX_FILE) throw new IOException();
            // Keep the validated file descriptor open so a replacement is picked up only on restart.
            var input = new BufferedInputStream(Channels.newInputStream(file), 65_536);
            var row = new ByteArrayOutputStream();
            do {
                value = input.read();
                if (value >= 0 && value != '\n') {
                    if (row.size() == MAX_ROW || offset + row.size() >= size) throw new IOException();
                    row.write(value);
                    continue;
                }
                if (value < 0 && row.size() == 0) break;
                if (++rows > 20_000) throw new IOException();
                byte[] bytes = row.toByteArray();
                try {
                    var feature = json.readTree(bytes);
                    var key = feature.path("key").asText();
                    if (!ZONE.matcher(key).matches()) throw new IllegalArgumentException();
                    var boundary = boundary(feature);
                    var bounds = boundary.getEnvelopeInternal();
                    var zone = new Zone(offset, bytes.length, checksum(bytes), bounds.getMinY(), bounds.getMaxY());
                    if (accepted.putIfAbsent(key, zone) != null) throw new IOException();
                } catch (RuntimeException unsupported) { omitted++; }
                offset += bytes.length + (value == '\n' ? 1 : 0);
                row.reset();
            } while (value >= 0);
            if (offset != size || file.size() != size || accepted.isEmpty()) throw new IOException();
            LoggerFactory.getLogger(NwsZoneIndex.class).info("NWS zone boundaries indexed={} unsupported={}", accepted.size(), omitted);
            return new Catalog(file, Map.copyOf(accepted));
        } catch (IOException | RuntimeException error) {
            close(file);
            LoggerFactory.getLogger(NwsZoneIndex.class).warn("NWS zone boundary catalog unavailable");
            return null;
        }
    }

    private Geometry boundary(JsonNode feature) {
        var shape = feature.path("geometry");
        var type = shape.path("type").asText();
        if (!"Polygon".equals(type) && !"MultiPolygon".equals(type)) throw new IllegalArgumentException();
        return spatial.nwsBoundary(new IntelligenceEvent.Shape(type, shape.get("coordinates")));
    }

    private static long checksum(byte[] bytes) {
        var crc = new CRC32C();
        crc.update(bytes);
        return crc.getValue();
    }

    private Geometry readBoundary(Zone zone) {
        var buffer = ByteBuffer.allocate(zone.bytes());
        try {
            while (buffer.hasRemaining()) {
                if (catalog.file().read(buffer, zone.offset() + buffer.position()) <= 0) return null;
            }
            if (checksum(buffer.array()) != zone.checksum()) return null;
            return boundary(json.readTree(buffer.array()));
        } catch (IOException | RuntimeException unavailable) {
            return null;
        }
    }

    private static void close(FileChannel file) {
        if (file != null) {
            try { file.close(); }
            catch (IOException ignored) { LoggerFactory.getLogger(NwsZoneIndex.class).warn("Could not close NOAA zone catalog"); }
        }
    }

    @PreDestroy void close() { if (catalog != null) close(catalog.file()); }

    public boolean available() { return catalog != null && catalog.file().isOpen(); }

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
            if (!available()) return best;
            var keys = event.attributes().getOrDefault("zoneKeys", "");
            if (keys.isEmpty()) return best;
            for (String key : keys.split(",")) {
                var zone = catalog.zones().get(key);
                if (zone == null) continue;
                double degrees = radiusKm / 110.0;
                if (latitude + degrees < zone.south() || latitude - degrees > zone.north()) continue;
                if (results.size() >= 3000 && !results.containsKey(key)) continue;
                var candidate = results.computeIfAbsent(key, ignored -> {
                    var boundary = readBoundary(zone);
                    return boundary == null ? new SpatialGeometry.LocationMatch(null, null, "NWS_ZONE_COVERAGE_UNAVAILABLE")
                        : spatial.locationGeometry(boundary, latitude, longitude);
                });
                if (candidate.distanceKm() != null && (best.distanceKm() == null || candidate.distanceKm() < best.distanceKm())) {
                    best = new SpatialGeometry.LocationMatch(candidate.intersects(), candidate.distanceKm(), "NWS_PUBLISHED_ZONE_BOUNDARY");
                    if (Boolean.TRUE.equals(best.intersects())) return best;
                }
            }
            return best;
        }
    }
}
