package com.nci.backend.emergency;

import com.nci.backend.hazard.service.GeoDistance;
import com.nci.backend.provider.ProviderException;
import com.nci.backend.provider.ProviderHttp;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class EmergencyFacilities {
    private static final int RADIUS_KM = 25;
    private static final int UPSTREAM_LIMIT = 500;
    private static final int DISPLAY_LIMIT = 15;
    private static final int RESPONSE_LIMIT = 512_000;
    private static final int CACHE_LIMIT = 256;
    private static final String STRUCTURES = "https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer";
    private static final String OPEN_SHELTERS = "https://gis.fema.gov/arcgis/rest/services/NSS/FEMA_NSS/FeatureServer/0";

    private enum Source {
        USGS("U.S. Geological Survey · The National Map", Duration.ofMinutes(15)),
        FEMA("FEMA · ESF #6 Shelter System, with American Red Cross data", Duration.ofMinutes(2));

        private final String attribution;
        private final Duration cacheAge;

        Source(String attribution, Duration cacheAge) {
            this.attribution = attribution;
            this.cacheAge = cacheAge;
        }
    }

    public enum Category {
        HOSPITAL(Source.USGS, STRUCTURES + "/49"),
        POLICE(Source.USGS, STRUCTURES + "/53"),
        FIRE(Source.USGS, STRUCTURES + "/51"),
        SHELTER(Source.FEMA, OPEN_SHELTERS);

        private final Source source;
        private final String layer;

        Category(Source source, String layer) {
            this.source = source;
            this.layer = layer;
        }
    }

    public enum Status { AVAILABLE, BUSY, UNAVAILABLE }

    public record Facility(long id, String name, String address, double distanceKm, Instant sourceDate) {}
    public record Directory(Status status, Category category, int radiusKm, String source, String sourceUrl,
                            Instant retrievedAt, boolean incomplete, List<Facility> facilities) {}
    public record FacilityPoint(long id, String name, String address, double longitude, double latitude, Instant sourceDate) {}
    public record Inventory(Status status, String sourceUrl, Instant retrievedAt, boolean limited, List<FacilityPoint> points) {}

    public record Bounds(double west, double south, double east, double north) {
        public Bounds {
            if (!(west >= -180 && east <= 180 && south >= -85 && north <= 85
                    && east > west && north > south && east - west <= 4 && north - south <= 4))
                throw new IllegalArgumentException("Unsupported inventory envelope");
        }
    }

    record InventorySearch(Category category, Bounds bounds) {}
    private record ReadPoints(boolean incomplete, List<FacilityPoint> points) {}

    // One integer step represents one tenth of a degree. Search results depend only on that grid cell.
    record Search(Category category, int latitudeCell, int longitudeCell) {
        double latitude() { return latitudeCell / 10.0; }
        double longitude() { return longitudeCell / 10.0; }
    }

    private final Clock clock;
    private final GeoDistance distance;
    private final ObjectMapper json;
    private final RestClient client;
    private final LinkedHashMap<Search, Directory> cache = new LinkedHashMap<>();
    private final LinkedHashMap<InventorySearch, Inventory> inventories = new LinkedHashMap<>();
    private final EnumMap<Source, Instant> nextRequest = new EnumMap<>(Source.class);
    private final EnumMap<Source, Instant> unavailableUntil = new EnumMap<>(Source.class);
    private final EnumSet<Source> refreshing = EnumSet.noneOf(Source.class);

    @Autowired
    public EmergencyFacilities(Clock clock, GeoDistance distance, ObjectMapper json) {
        this(clock, distance, json, ProviderHttp.client(2_000, 7_000));
    }

    EmergencyFacilities(Clock clock, GeoDistance distance, ObjectMapper json, RestClient client) {
        this.clock = clock;
        this.distance = distance;
        this.json = json;
        this.client = client;
    }

    public Directory nearby(Category category, int latitudeCell, int longitudeCell) {
        var search = new Search(category, latitudeCell, longitudeCell);
        var source = category.source;
        synchronized (cache) {
            var now = clock.instant();
            var cached = cache.get(search);
            if (cached != null && cached.retrievedAt().plus(source.cacheAge).isAfter(now)) return cached;
            var status = reserve(source, now);
            if (status != Status.AVAILABLE) return directory(category, status, null, false, List.of());
        }
        try {
            byte[] body = ProviderHttp.get(client, sourceQuery(search), "application/json", RESPONSE_LIMIT);
            var result = parse(search, json.readTree(body), clock.instant());
            synchronized (cache) {
                cache.remove(search);
                cache.put(search, result);
                if (cache.size() > CACHE_LIMIT) cache.pollFirstEntry();
            }
            return result;
        } catch (ProviderException | JacksonException unavailable) {
            synchronized (cache) { unavailableUntil.put(source, clock.instant().plusSeconds(60)); }
            return directory(category, Status.UNAVAILABLE, null, false, List.of());
        } finally {
            synchronized (cache) { refreshing.remove(source); }
        }
    }

    public Inventory inventory(Category category, Bounds bounds) {
        if (category.source != Source.USGS) throw new IllegalArgumentException("Unsupported structures layer");
        var search = new InventorySearch(category, bounds);
        synchronized (cache) {
            var now = clock.instant();
            var cached = inventories.get(search);
            if (cached != null && cached.retrievedAt().plus(Source.USGS.cacheAge).isAfter(now)) return cached;
            var status = reserve(Source.USGS, now);
            if (status != Status.AVAILABLE) return new Inventory(status, category.layer, null, false, List.of());
        }
        try {
            byte[] body = ProviderHttp.get(client, inventoryQuery(search), "application/json", RESPONSE_LIMIT);
            var retrieved = clock.instant();
            var records = readPoints(category, json.readTree(body), retrieved);
            var inventory = new Inventory(Status.AVAILABLE, category.layer, retrieved, records.incomplete(), records.points());
            synchronized (cache) {
                inventories.remove(search);
                inventories.put(search, inventory);
                if (inventories.size() > 64) inventories.pollFirstEntry();
            }
            return inventory;
        } catch (ProviderException | JacksonException unavailable) {
            synchronized (cache) { unavailableUntil.put(Source.USGS, clock.instant().plusSeconds(60)); }
            return new Inventory(Status.UNAVAILABLE, category.layer, null, false, List.of());
        } finally {
            synchronized (cache) { refreshing.remove(Source.USGS); }
        }
    }

    private Status reserve(Source source, Instant now) {
        if (now.isBefore(unavailableUntil.getOrDefault(source, Instant.MIN))) return Status.UNAVAILABLE;
        if (refreshing.contains(source) || now.isBefore(nextRequest.getOrDefault(source, Instant.MIN))) return Status.BUSY;
        refreshing.add(source);
        nextRequest.put(source, now.plusSeconds(1));
        return Status.AVAILABLE;
    }

    static URI sourceQuery(Search search) {
        boolean shelter = search.category() == Category.SHELTER;
        return UriComponentsBuilder.fromUriString(search.category().layer + "/query")
                .queryParam("f", "json")
                .queryParam("where", shelter ? "shelter_status_code='OPEN'" : "1=1")
                .queryParam("geometry", search.longitude() + "," + search.latitude())
                .queryParam("geometryType", "esriGeometryPoint")
                .queryParam("spatialRel", "esriSpatialRelIntersects")
                .queryParam("inSR", 4326)
                .queryParam("outSR", 4326)
                .queryParam("distance", RADIUS_KM * 1_000)
                .queryParam("units", "esriSRUnit_Meter")
                .queryParam("outFields", shelter
                        ? "shelter_id,shelter_name,address_1,city,shelter_status_code,shelter_open_date"
                        : "OBJECTID,NAME,ADDRESS,CITY,STATE,LOADDATE")
                .queryParam("returnGeometry", "true")
                .queryParam("resultRecordCount", UPSTREAM_LIMIT)
                .build().encode().toUri();
    }

    static URI inventoryQuery(InventorySearch search) {
        var bounds = search.bounds();
        return UriComponentsBuilder.fromUriString(search.category().layer + "/query")
                .queryParam("f", "json")
                .queryParam("where", "1=1")
                .queryParam("geometryType", "esriGeometryEnvelope")
                .queryParam("geometry", bounds.west() + "," + bounds.south() + "," + bounds.east() + "," + bounds.north())
                .queryParam("spatialRel", "esriSpatialRelIntersects")
                .queryParam("inSR", 4326)
                .queryParam("outSR", 4326)
                .queryParam("outFields", "OBJECTID,NAME,ADDRESS,CITY,STATE,LOADDATE")
                .queryParam("returnGeometry", "true")
                .queryParam("orderByFields", "OBJECTID")
                .queryParam("resultRecordCount", UPSTREAM_LIMIT)
                .build().encode().toUri();
    }

    Directory parse(Search search, JsonNode root, Instant retrievedAt) {
        var records = readPoints(search.category(), root, retrievedAt);
        var facilities = new ArrayList<Facility>();
        var seen = new HashSet<Long>();
        for (var point : records.points()) {
            double distanceKm = distance.kilometers(search.latitude(), search.longitude(), point.latitude(), point.longitude());
            if (distanceKm > RADIUS_KM || !seen.add(point.id())) continue;
            facilities.add(new Facility(point.id(), point.name(), point.address(), Math.round(distanceKm * 10) / 10.0, point.sourceDate()));
        }
        facilities.sort(Comparator.comparingDouble(Facility::distanceKm).thenComparing(Facility::name).thenComparingLong(Facility::id));
        return directory(search.category(), Status.AVAILABLE, retrievedAt, records.incomplete() || facilities.size() > DISPLAY_LIMIT,
                facilities.stream().limit(DISPLAY_LIMIT).toList());
    }

    private ReadPoints readPoints(Category category, JsonNode root, Instant retrievedAt) {
        if (root == null) throw new ProviderException(false);
        var rows = root.path("features");
        if (root.has("error") || !rows.isArray() || rows.size() > UPSTREAM_LIMIT
                || root.path("spatialReference").path("wkid").asInt() != 4326) throw new ProviderException(false);
        var points = new ArrayList<FacilityPoint>();
        int rejected = 0;
        boolean shelter = category == Category.SHELTER;
        for (var row : rows) {
            var point = row.path("geometry");
            var fields = row.path("attributes");
            var identifier = fields.path(shelter ? "shelter_id" : "objectid");
            var x = point.path("x");
            var y = point.path("y");
            String name = text(fields, shelter ? "shelter_name" : "name");
            if (!identifier.isIntegralNumber() || !identifier.canConvertToLong() || identifier.asLong() <= 0 || name.isBlank()
                    || !x.isNumber() || !y.isNumber() || !Double.isFinite(x.asDouble()) || !Double.isFinite(y.asDouble())
                    || Math.abs(x.asDouble()) > 180 || Math.abs(y.asDouble()) > 90
                    || (shelter && !"OPEN".equals(text(fields, "shelter_status_code")))) {
                rejected++;
                continue;
            }
            String address = Stream.of(text(fields, shelter ? "address_1" : "address"), text(fields, "city"),
                    shelter ? "" : text(fields, "state")).filter(value -> !value.isBlank()).collect(Collectors.joining(", "));
            var sourceDate = fields.path(shelter ? "shelter_open_date" : "loaddate");
            Instant date = sourceDate.isIntegralNumber() && sourceDate.canConvertToLong() && sourceDate.asLong() > 0
                    ? Instant.ofEpochMilli(sourceDate.asLong()) : null;
            if (date != null && date.isAfter(retrievedAt)) {
                rejected++;
                if (shelter) continue;
                date = null;
            }
            points.add(new FacilityPoint(identifier.asLong(), name, address, x.asDouble(), y.asDouble(), date));
        }
        if (!rows.isEmpty() && points.isEmpty()) throw new ProviderException(false);
        return new ReadPoints(rejected > 0 || root.path("exceededTransferLimit").asBoolean() || rows.size() == UPSTREAM_LIMIT,
                List.copyOf(points));
    }

    private static String text(JsonNode fields, String field) {
        var value = fields.path(field);
        if (!value.isString()) return "";
        String text = value.asText().strip();
        return text.length() <= 256 ? text : "";
    }

    private static Directory directory(Category category, Status status, Instant retrievedAt, boolean incomplete,
                                       List<Facility> facilities) {
        return new Directory(status, category, RADIUS_KM, category.source.attribution, category.layer, retrievedAt, incomplete, facilities);
    }
}
