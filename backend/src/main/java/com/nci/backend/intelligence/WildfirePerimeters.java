package com.nci.backend.intelligence;

import com.nci.backend.provider.ProviderHttp;
import com.nci.backend.route.dto.RoutePoint;
import com.nci.backend.route.service.RouteGeometry;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.TopologyException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class WildfirePerimeters {
    static final String SOURCE = "https://www.arcgis.com/home/item.html?id=d1c32af3212341869b3c810f1a215824";
    private static final String QUERY_BASE = "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/"
        + "WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query?where=attr_IncidentTypeCategory%3D%27WF%27"
        + "&outFields=OBJECTID,poly_IncidentName,poly_DateCurrent,poly_PolygonDateTime,poly_GISAcres,attr_IncidentTypeCategory"
        + "&outSR=4326&returnZ=false&f=geojson";
    private static final URI QUERY = URI.create(QUERY_BASE
        + "&orderByFields=poly_DateCurrent%20DESC%2COBJECTID%20ASC&resultRecordCount=101&maxAllowableOffset=0.0002");
    private static final int LIMIT = 100;
    private static final long ROUTE_WORK = 8_000_000;
    private static final Duration FRESH = Duration.ofMinutes(5);
    private static final Duration STALE = Duration.ofHours(1);
    private static final Duration RETRY = Duration.ofSeconds(45);
    private static final Instant EARLIEST = Instant.parse("2000-01-01T00:00:00Z");
    private static final Set<String> WGS84 = Set.of("EPSG:4326", "urn:ogc:def:crs:OGC:1.3:CRS84", "urn:ogc:def:crs:EPSG::4326");
    private static final Set<String> RETRY_TOPOLOGY = Set.of("COLLAPSED_COMPONENT", "SELF_INTERSECTION", "NESTED_SHELLS");
    private static final int FINER_LIMIT = 16;

    public record Incident(long id, String name, Instant mappedAt, Instant sourceUpdatedAt, Double sourceAcres,
                           String geometryProcessing, String originalGeometrySha256, boolean finerSource) {}
    public record Perimeter(Incident incident, double latitude, double longitude, IntelligenceEvent.Shape geometry) {}
    public record Diagnostics(int rowsExamined, int repaired, int finerSourceRows, Map<String, Integer> rejectionReasons,
                              String responseSha256, String finerResponseSha256) {}
    public record MapReport(String coverage, Instant retrievedAt, String sourceUrl, int rejected, boolean truncated,
                            List<Perimeter> items, Diagnostics diagnostics, String sourceIssue) {}
    public record Match(Incident incident, SpatialGeometry.RouteMatch spatial) {}
    public record RouteReport(String coverage, Instant retrievedAt, String sourceUrl, int rejected, boolean truncated,
                              List<Match> items, Diagnostics diagnostics, String sourceIssue) {}
    private record Shape(Perimeter perimeter, Geometry geometry) {}
    private record Snapshot(Instant retrievedAt, int rejected, boolean truncated, List<Shape> items, Diagnostics diagnostics) {}
    private record Refinement(JsonNode properties, String reason) {}

    private final ObjectMapper json;
    private final Clock clock;
    private final SpatialGeometry spatial;
    private final RouteGeometry routes;
    private final WildfireBoundary boundaries;
    private final Supplier<byte[]> download;
    private final Function<List<Long>,byte[]> finerDownload;
    private final ReentrantLock refresh = new ReentrantLock();
    private volatile Snapshot snapshot;
    private volatile Instant nextAttempt = Instant.MIN;
    private volatile String sourceIssue;

    @Autowired
    public WildfirePerimeters(ObjectMapper json, Clock clock, SpatialGeometry spatial, RouteGeometry routes) {
        this(json, clock, spatial, routes, sourceDownload(), finerDownload());
    }

    WildfirePerimeters(ObjectMapper json, Clock clock, SpatialGeometry spatial, RouteGeometry routes, Supplier<byte[]> download) {
        this(json, clock, spatial, routes, download, ids -> null);
    }

    WildfirePerimeters(ObjectMapper json, Clock clock, SpatialGeometry spatial, RouteGeometry routes,
                       Supplier<byte[]> download, Function<List<Long>,byte[]> finerDownload) {
        this.json = json;
        this.clock = clock;
        this.spatial = spatial;
        this.routes = routes;
        this.boundaries = new WildfireBoundary(json, spatial);
        this.download = download;
        this.finerDownload = finerDownload;
    }

    private static Supplier<byte[]> sourceDownload() {
        var client = ProviderHttp.client(2500, 5000);
        return () -> ProviderHttp.get(client, QUERY, "application/geo+json,application/json", 3_000_000);
    }

    private static Function<List<Long>, byte[]> finerDownload() {
        var client = ProviderHttp.client(1800, 3500);
        return ids -> {
            var objectIds = ids.stream().map(String::valueOf).collect(Collectors.joining(","));
            var uri = URI.create(QUERY_BASE + "&objectIds=" + objectIds + "&maxAllowableOffset=0.000025");
            return ProviderHttp.get(client, uri, "application/geo+json,application/json", 3_000_000);
        };
    }

    public MapReport map() {
        var current = current();
        if (current == null) return new MapReport("UNAVAILABLE", null, SOURCE, 0, false, List.of(), null, sourceIssue);
        return new MapReport(coverage(current), current.retrievedAt(), SOURCE, current.rejected(), current.truncated(),
            current.items().stream().map(Shape::perimeter).toList(), current.diagnostics(), sourceIssue);
    }

    public RouteReport route(List<RoutePoint> points) {
        double length = routes.validateAndLength(points, 20_000);
        var current = current();
        if (current == null) return new RouteReport("UNAVAILABLE", null, SOURCE, 0, false, List.of(), null, sourceIssue);
        double south = points.stream().mapToDouble(RoutePoint::latitude).min().orElseThrow();
        double north = points.stream().mapToDouble(RoutePoint::latitude).max().orElseThrow();
        double west = points.getFirst().longitude(), east = west, previous = west;
        for (var point : points) {
            double longitude = point.longitude() + 360 * Math.rint((previous - point.longitude()) / 360);
            west = Math.min(west, longitude);
            east = Math.max(east, longitude);
            previous = longitude;
        }
        long parts = points.size() - 1L + (long) Math.ceil(length / 2);
        var items = new ArrayList<Match>();
        boolean truncated = current.truncated();
        long work = 0;
        for (var item : current.items()) {
            var bounds = item.geometry().getEnvelopeInternal();
            if (bounds.getMaxY() < south || bounds.getMinY() > north) continue;
            // Align longitude ranges just as the per-segment intersection aligns world copies.
            double shift = 360 * Math.rint(((east + west) / 2 - bounds.centre().x) / 360);
            if (east - west + bounds.getWidth() < 180 && (bounds.getMaxX() + shift < west || bounds.getMinX() + shift > east)) continue;
            long cost = parts * item.geometry().getNumPoints();
            if (work + cost > ROUTE_WORK || items.size() == 30) {
                truncated = true;
                continue;
            }
            work += cost;
            try {
                var match = spatial.routeGeometry(item.geometry(), points);
                if (Boolean.TRUE.equals(match.intersects())) items.add(new Match(item.perimeter().incident(), match));
                if (match.intersects() == null) truncated = true;
            } catch (TopologyException invalidOverlay) {
                truncated = true;
            }
        }
        return new RouteReport(coverage(current), current.retrievedAt(), SOURCE, current.rejected(), truncated,
            List.copyOf(items), current.diagnostics(), sourceIssue);
    }

    private Snapshot current() {
        var cached = snapshot;
        var now = clock.instant();
        if (fresh(cached, now) || now.isBefore(nextAttempt))
            return usable(cached, now);
        if (!refresh.tryLock()) return usable(cached, now);
        try {
            now = clock.instant();
            cached = snapshot;
            if (fresh(cached, now) || now.isBefore(nextAttempt))
                return usable(cached, now);
            try {
                var fetched = parse(download.get(), clock.instant());
                if (fetched.rejected() > 0 && fetched.items().isEmpty()) {
                    sourceIssue = "NO_VALID_ROWS";
                    nextAttempt = clock.instant().plus(RETRY);
                    if (usable(cached, clock.instant()) != null && !cached.items().isEmpty()) return cached;
                } else sourceIssue = null;
                snapshot = fetched;
                return snapshot;
            } catch (WildfireBoundary.Rejected unsupported) {
                sourceIssue = unsupported.getMessage();
                nextAttempt = clock.instant().plus(RETRY);
                return usable(cached, clock.instant());
            } catch (com.nci.backend.provider.ProviderException | tools.jackson.core.JacksonException | IllegalArgumentException unavailable) {
                sourceIssue = "SOURCE_UNAVAILABLE";
                nextAttempt = clock.instant().plus(RETRY);
                return usable(cached, clock.instant());
            }
        } finally {
            refresh.unlock();
        }
    }

    private Snapshot usable(Snapshot cached, Instant now) {
        return cached == null || !now.isBefore(cached.retrievedAt().plus(STALE)) ? null : cached;
    }

    private boolean fresh(Snapshot cached, Instant now) {
        return cached != null && (cached.rejected() == 0 || !cached.items().isEmpty())
            && now.isBefore(cached.retrievedAt().plus(FRESH));
    }

    private String coverage(Snapshot current) {
        if (current.rejected() > 0 && current.items().isEmpty()) return "UNAVAILABLE";
        return clock.instant().isBefore(current.retrievedAt().plus(FRESH)) ? "PARTIAL" : "STALE";
    }

    private Snapshot parse(byte[] body, Instant now) {
        JsonNode root = json.readTree(body);
        var features = features(root, LIMIT + 1);
        var items = new ArrayList<Shape>();
        var ids = new HashSet<Long>();
        var reasons = new TreeMap<String, Integer>();
        var requested = new LinkedHashMap<Long, Refinement>();
        int examined = Math.min(LIMIT, features.size());
        for (int index = 0; index < examined; index++) {
            var feature = features.get(index);
            try {
                var shape = parseFeature(feature, now, false);
                var incident = shape.perimeter().incident();
                if (!ids.add(incident.id())) throw new WildfireBoundary.Rejected("DUPLICATE_ID");
                items.add(shape);
            } catch (WildfireBoundary.Rejected invalid) {
                reasons.merge(invalid.getMessage(), 1, Integer::sum);
                if (RETRY_TOPOLOGY.contains(invalid.getMessage()) && requested.size() < FINER_LIMIT) {
                    var props = feature.path("properties");
                    requested.putIfAbsent(props.path("OBJECTID").asLong(), new Refinement(props, invalid.getMessage()));
                }
            }
        }
        ids.forEach(requested::remove);
        String finerHash = refine(requested, reasons, items, now);
        int repaired = 0, refined = 0;
        for (var shape : items) {
            var incident = shape.perimeter().incident();
            if (!incident.geometryProcessing().equals("VALIDATED_SOURCE")) repaired++;
            if (incident.finerSource()) refined++;
        }
        boolean truncated = features.size() > LIMIT || root.path("properties").path("exceededTransferLimit").asBoolean(false);
        return new Snapshot(now, examined - items.size(), truncated, List.copyOf(items),
            new Diagnostics(examined, repaired, refined, Map.copyOf(reasons), digest(body), finerHash));
    }

    private String refine(Map<Long,Refinement> requested, Map<String,Integer> reasons, List<Shape> items, Instant now) {
        if (requested.isEmpty()) return null;
        try {
            var body = finerDownload.apply(List.copyOf(requested.keySet()));
            if (body == null) return null;
            var seen = new HashSet<Long>();
            for (var feature : features(json.readTree(body), requested.size())) {
                var props = feature.path("properties");
                long id = props.path("OBJECTID").asLong();
                var original = requested.get(id);
                // Covers incident identity, revision dates and publisher acreage in the fixed field list.
                if (original == null || !props.equals(original.properties()) || !seen.add(id)) continue;
                try {
                    items.add(parseFeature(feature, now, true));
                    reasons.computeIfPresent(original.reason(), (key, count) -> count <= 1 ? null : count - 1);
                } catch (WildfireBoundary.Rejected unchanged) {
                    // The initial diagnostic remains valid when the finer geometry is also unusable.
                }
            }
            return digest(body);
        } catch (com.nci.backend.provider.ProviderException | tools.jackson.core.JacksonException | WildfireBoundary.Rejected unavailable) {
            return null;
        }
    }

    private JsonNode features(JsonNode root, int limit) {
        var collection = root.path("features");
        if (!"FeatureCollection".equals(root.path("type").asText()) || !collection.isArray() || collection.size() > limit)
            throw new WildfireBoundary.Rejected("INVALID_COLLECTION");
        var crs = root.get("crs");
        if (crs != null && (!"name".equals(crs.path("type").asText()) || !WGS84.contains(crs.path("properties").path("name").asText())))
            throw new WildfireBoundary.Rejected("UNSUPPORTED_CRS");
        return collection;
    }

    private Shape parseFeature(JsonNode feature, Instant now, boolean finer) {
        var props = feature.path("properties");
        var id = props.path("OBJECTID");
        if (!"Feature".equals(feature.path("type").asText()) || !id.isIntegralNumber() || !id.canConvertToLong() || id.asLong() <= 0
            || !"WF".equals(props.path("attr_IncidentTypeCategory").asText()))
            throw new WildfireBoundary.Rejected("INVALID_WILDFIRE_RECORD");
        var boundary = feature.path("geometry");
        var result = boundaries.normalize(boundary);
        var geometry = result.geometry();
        var center = geometry.getEnvelopeInternal().centre();
        var name = props.path("poly_IncidentName").asText("").replaceAll("\\p{Cntrl}", " ").strip();
        if (name.codePointCount(0, name.length()) > 160) name = name.substring(0, name.offsetByCodePoints(0, 160));
        var acres = props.path("poly_GISAcres");
        Double area = acres.isNumber() && Double.isFinite(acres.asDouble()) && acres.asDouble() >= 0 ? acres.asDouble() : null;
        var incident = new Incident(id.asLong(), name.isBlank() ? "Unnamed wildfire" : name,
            date(props.path("poly_PolygonDateTime"), now), date(props.path("poly_DateCurrent"), now), area,
            result.method(), digest(json.writeValueAsBytes(boundary)), finer);
        return new Shape(new Perimeter(incident, center.y, ((center.x + 180) % 360 + 360) % 360 - 180, result.shape()), geometry);
    }

    private String digest(byte[] bytes) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); }
        catch (NoSuchAlgorithmException missing) { throw new IllegalStateException(missing); }
    }

    private Instant date(JsonNode value, Instant now) {
        if (!value.isIntegralNumber() || !value.canConvertToLong()) return null;
        var time = Instant.ofEpochMilli(value.asLong());
        return time.isBefore(EARLIEST) || time.isAfter(now.plus(Duration.ofDays(2))) ? null : time;
    }
}
