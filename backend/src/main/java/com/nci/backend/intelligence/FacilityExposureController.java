package com.nci.backend.intelligence;

import com.nci.backend.emergency.EmergencyFacilities;
import com.nci.backend.emergency.EmergencyFacilities.Bounds;
import com.nci.backend.emergency.EmergencyFacilities.Category;
import com.nci.backend.emergency.EmergencyFacilities.FacilityPoint;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/intelligence/exposure")
public class FacilityExposureController {
    private static final String INVENTORY_ATTRIBUTION = "Map services and data available from U.S. Geological Survey, National Geospatial Program.";
    private static final Set<String> OFFICIAL_TYPES = Set.of("OFFICIAL_WARNING", "OFFICIAL_WATCH", "OFFICIAL_ADVISORY");

    public record Warning(String title, String sourceUrl, Instant issuedAt, Instant updatedAt, Instant expiresAt,
            Instant retrievedAt) {}

    public record Report(String status, Category category, Warning warning, String inventoryAttribution,
            String inventorySourceUrl, Instant inventoryRetrievedAt, Instant assessedAt,
            Integer intersectingRecords, List<FacilityPoint> facilities) {}

    private final IntelligenceService intelligence;
    private final SpatialGeometry spatial;
    private final EmergencyFacilities facilities;
    private final Clock clock;

    public FacilityExposureController(IntelligenceService intelligence, SpatialGeometry spatial,
            EmergencyFacilities facilities, Clock clock) {
        this.intelligence = intelligence;
        this.spatial = spatial;
        this.facilities = facilities;
        this.clock = clock;
    }

    @GetMapping("/facilities")
    public ResponseEntity<Report> exposure(@RequestParam String alertId, @RequestParam Category category) {
        if (alertId.isBlank() || alertId.length() > 500 || category == Category.SHELTER)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var snapshot = intelligence.snapshot("NWS");
        var now = clock.instant();
        var event = snapshot.items().stream()
                .filter(alert -> "NWS".equals(alert.source()) && alert.id().equals(alertId)
                        && OFFICIAL_TYPES.contains(alert.informationType()))
                .findFirst().orElse(null);
        if (event == null || !isCurrent(event, now) || event.retrievedAt().isBefore(now.minusSeconds(120)))
            return unavailable("WARNING_UNAVAILABLE", category, null);
        var warning = new Warning(event.title(), event.sourceUrl(), event.issuedAt(), event.updatedAt(), event.expiresAt(), event.retrievedAt());
        if (event.geometry() == null || !Set.of("Polygon", "MultiPolygon").contains(event.geometry().type()))
            return unavailable("BOUNDARY_UNSUPPORTED", category, warning);
        Geometry polygon = spatial.read(event.geometry());
        var envelope = polygon.getEnvelopeInternal();
        Bounds bounds;
        try {
            bounds = new Bounds(Math.floor(envelope.getMinX() * 100) / 100, Math.floor(envelope.getMinY() * 100) / 100,
                    Math.ceil(envelope.getMaxX() * 100) / 100, Math.ceil(envelope.getMaxY() * 100) / 100);
        } catch (IllegalArgumentException unsupported) {
            return unavailable("BOUNDARY_UNSUPPORTED", category, warning);
        }
        var inventory = facilities.inventory(category, bounds);
        now = clock.instant();
        if (!isCurrent(event, now)) return unavailable("WARNING_UNAVAILABLE", category, warning);
        if (inventory.status() != EmergencyFacilities.Status.AVAILABLE)
            return response(new Report("SOURCE_" + inventory.status().name(), category, warning, INVENTORY_ATTRIBUTION,
                    inventory.sourceUrl(), null, now, null, List.of()));
        var matches = matchedFacilities(polygon, inventory.points());
        return response(new Report(inventory.limited() ? "PARTIAL" : "AVAILABLE", category, warning,
                INVENTORY_ATTRIBUTION, inventory.sourceUrl(), inventory.retrievedAt(), now, matches.size(), matches));
    }

    private static boolean isCurrent(IntelligenceEvent event, Instant time) {
        return "CURRENT".equals(event.stateAt(time)) && !event.issuedAt().isAfter(time) && event.expiresAt() != null;
    }

    static List<FacilityPoint> matchedFacilities(Geometry polygon, List<FacilityPoint> points) {
        var area = PreparedGeometryFactory.prepare(polygon);
        var matches = new LinkedHashMap<Long, FacilityPoint>();
        for (var facility : points) {
            var coordinate = polygon.getFactory().createPoint(new Coordinate(facility.longitude(), facility.latitude()));
            if (area.covers(coordinate)) matches.putIfAbsent(facility.id(), facility);
        }
        return matches.values().stream()
                .sorted(Comparator.comparing(FacilityPoint::name).thenComparingLong(FacilityPoint::id)).toList();
    }

    private ResponseEntity<Report> unavailable(String status, Category category, Warning warning) {
        return response(new Report(status, category, warning, INVENTORY_ATTRIBUTION, null, null, clock.instant(), null, List.of()));
    }

    private static ResponseEntity<Report> response(Report report) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(report);
    }
}
