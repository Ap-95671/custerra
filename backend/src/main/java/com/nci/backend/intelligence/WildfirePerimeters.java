package com.nci.backend.intelligence;

import com.nci.backend.provider.ProviderHttp;
import com.nci.backend.route.dto.RoutePoint;
import com.nci.backend.route.service.RouteGeometry;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.TopologyException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class WildfirePerimeters {
    static final String SOURCE = "https://www.arcgis.com/home/item.html?id=d1c32af3212341869b3c810f1a215824";
    private static final URI QUERY = URI.create("https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/"
        + "WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query?where=attr_IncidentTypeCategory%3D%27WF%27"
        + "&outFields=OBJECTID,poly_IncidentName,poly_DateCurrent,poly_PolygonDateTime,poly_GISAcres,attr_IncidentTypeCategory"
        + "&orderByFields=poly_DateCurrent%20DESC%2COBJECTID%20ASC&resultRecordCount=101"
        + "&maxAllowableOffset=0.0002&outSR=4326&returnZ=false&f=geojson");
    private static final int LIMIT = 100;
    private static final long ROUTE_WORK = 8_000_000;
    private static final Duration FRESH = Duration.ofMinutes(5);
    private static final Duration STALE = Duration.ofHours(1);
    private static final Duration RETRY = Duration.ofSeconds(45);
    private static final Instant EARLIEST = Instant.parse("2000-01-01T00:00:00Z");

    public record Incident(long id, String name, Instant mappedAt, Instant sourceUpdatedAt, Double sourceAcres) {}
    public record Perimeter(Incident incident, double latitude, double longitude, IntelligenceEvent.Shape geometry) {}
    public record MapReport(String coverage, Instant retrievedAt, String sourceUrl, int rejected, boolean truncated,
                            List<Perimeter> items) {}
    public record Match(Incident incident, SpatialGeometry.RouteMatch spatial) {}
    public record RouteReport(String coverage, Instant retrievedAt, String sourceUrl, int rejected, boolean truncated,
                              List<Match> items) {}
    private record Shape(Perimeter perimeter, Geometry geometry) {}
    private record Snapshot(Instant retrievedAt, int rejected, boolean truncated, List<Shape> items) {}

    private final ObjectMapper json;
    private final Clock clock;
    private final SpatialGeometry spatial;
    private final RouteGeometry routes;
    private final Supplier<byte[]> download;
    private final ReentrantLock refresh = new ReentrantLock();
    private volatile Snapshot snapshot;
    private volatile Instant nextAttempt = Instant.MIN;

    @Autowired
    public WildfirePerimeters(ObjectMapper json, Clock clock, SpatialGeometry spatial, RouteGeometry routes) {
        this(json, clock, spatial, routes, sourceDownload());
    }

    WildfirePerimeters(ObjectMapper json, Clock clock, SpatialGeometry spatial, RouteGeometry routes, Supplier<byte[]> download) {
        this.json = json;
        this.clock = clock;
        this.spatial = spatial;
        this.routes = routes;
        this.download = download;
    }

    private static Supplier<byte[]> sourceDownload() {
        var client = ProviderHttp.client(2500, 5000);
        return () -> ProviderHttp.get(client, QUERY, "application/geo+json,application/json", 3_000_000);
    }

    public MapReport map() {
        var current = current();
        if (current == null) return new MapReport("UNAVAILABLE", null, SOURCE, 0, false, List.of());
        return new MapReport(coverage(current), current.retrievedAt(), SOURCE, current.rejected(), current.truncated(),
            current.items().stream().map(Shape::perimeter).toList());
    }

    public RouteReport route(List<RoutePoint> points) {
        double length = routes.validateAndLength(points, 20_000);
        var current = current();
        if (current == null) return new RouteReport("UNAVAILABLE", null, SOURCE, 0, false, List.of());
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
        return new RouteReport(coverage(current), current.retrievedAt(), SOURCE, current.rejected(), truncated, List.copyOf(items));
    }

    private Snapshot current() {
        var cached = snapshot;
        var now = clock.instant();
        if ((cached != null && now.isBefore(cached.retrievedAt().plus(FRESH))) || now.isBefore(nextAttempt))
            return usable(cached, now);
        if (!refresh.tryLock()) return usable(cached, now);
        try {
            now = clock.instant();
            cached = snapshot;
            if ((cached != null && now.isBefore(cached.retrievedAt().plus(FRESH))) || now.isBefore(nextAttempt))
                return usable(cached, now);
            try {
                snapshot = parse(download.get(), clock.instant());
                return snapshot;
            } catch (com.nci.backend.provider.ProviderException | tools.jackson.core.JacksonException | IllegalArgumentException unavailable) {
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

    private String coverage(Snapshot current) {
        return clock.instant().isBefore(current.retrievedAt().plus(FRESH)) ? "PARTIAL" : "STALE";
    }

    private Snapshot parse(byte[] body, Instant now) {
        JsonNode root = json.readTree(body);
        var features = root.path("features");
        if (!"FeatureCollection".equals(root.path("type").asText()) || !features.isArray() || features.size() > LIMIT + 1)
            throw new IllegalArgumentException("Unexpected WFIGS collection");
        var items = new ArrayList<Shape>();
        var ids = new HashSet<Long>();
        int rejected = 0;
        for (int index = 0; index < Math.min(LIMIT, features.size()); index++) {
            try {
                var shape = parseFeature(features.get(index), now);
                if (!ids.add(shape.perimeter().incident().id())) throw new IllegalArgumentException("Duplicate WFIGS id");
                items.add(shape);
            } catch (IllegalArgumentException invalid) {
                rejected++;
            }
        }
        if (!features.isEmpty() && items.isEmpty()) throw new IllegalArgumentException("No valid WFIGS records");
        boolean truncated = features.size() > LIMIT || root.path("properties").path("exceededTransferLimit").asBoolean(false);
        return new Snapshot(now, rejected, truncated, List.copyOf(items));
    }

    private Shape parseFeature(JsonNode feature, Instant now) {
        var props = feature.path("properties");
        var id = props.path("OBJECTID");
        if (!id.isIntegralNumber() || !id.canConvertToLong() || id.asLong() <= 0
            || !"WF".equals(props.path("attr_IncidentTypeCategory").asText()))
            throw new IllegalArgumentException("Invalid wildfire incident");
        var boundary = feature.path("geometry");
        var type = boundary.path("type").asText();
        if (!"Polygon".equals(type) && !"MultiPolygon".equals(type)) throw new IllegalArgumentException("No published area");
        var shape = new IntelligenceEvent.Shape(type, boundary.path("coordinates"));
        var geometry = spatial.read(shape);
        var center = geometry.getEnvelopeInternal().centre();
        var name = props.path("poly_IncidentName").asText("").replaceAll("\\p{Cntrl}", " ").strip();
        if (name.codePointCount(0, name.length()) > 160) name = name.substring(0, name.offsetByCodePoints(0, 160));
        var acres = props.path("poly_GISAcres");
        Double area = acres.isNumber() && Double.isFinite(acres.asDouble()) && acres.asDouble() >= 0 ? acres.asDouble() : null;
        var incident = new Incident(id.asLong(), name.isBlank() ? "Unnamed wildfire" : name,
            date(props.path("poly_PolygonDateTime"), now), date(props.path("poly_DateCurrent"), now), area);
        return new Shape(new Perimeter(incident, center.y, ((center.x + 180) % 360 + 360) % 360 - 180, shape), geometry);
    }

    private Instant date(JsonNode value, Instant now) {
        if (!value.isIntegralNumber() || !value.canConvertToLong()) return null;
        var time = Instant.ofEpochMilli(value.asLong());
        return time.isBefore(EARLIEST) || time.isAfter(now.plus(Duration.ofDays(2))) ? null : time;
    }
}
