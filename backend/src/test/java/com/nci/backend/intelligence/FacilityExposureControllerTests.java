package com.nci.backend.intelligence;

import com.nci.backend.emergency.EmergencyFacilities;
import com.nci.backend.emergency.EmergencyFacilities.Bounds;
import com.nci.backend.emergency.EmergencyFacilities.FacilityPoint;
import com.nci.backend.emergency.EmergencyFacilities.Inventory;
import com.nci.backend.emergency.EmergencyFacilities.Status;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.ObjectMapper;

import static com.nci.backend.emergency.EmergencyFacilities.Category.HOSPITAL;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FacilityExposureControllerTests {
    private static final String PATH = "/api/v1/intelligence/exposure/facilities";
    private static final Instant NOW = Instant.parse("2026-11-26T12:00:00Z");
    private static final String ID = "urn:oid:fixture";
    private static final String POLYGON = """
            [[[-123,37],[-122,37],[-122,38],[-123,38],[-123,37]],
             [[-122.7,37.4],[-122.3,37.4],[-122.3,37.6],[-122.7,37.6],[-122.7,37.4]]]
            """;
    private final ObjectMapper json = new ObjectMapper();
    private final IntelligenceService intelligence = mock(IntelligenceService.class);
    private final EmergencyFacilities facilities = mock(EmergencyFacilities.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new FacilityExposureController(
            intelligence, new SpatialGeometry(), facilities, Clock.fixed(NOW, ZoneOffset.UTC))).build();

    @Test void includesBoundaryPointsExcludesHolesAndPreservesSourceCompleteness() throws Exception {
        warn("CURRENT", POLYGON);
        var inside = point(1, "Interior fixture", -122.9, 37.8);
        var boundary = point(2, "Boundary fixture", -122.9, 37);
        var hole = point(3, "Hole fixture", -122.5, 37.5);
        var exterior = point(4, "Exterior fixture", -121.9, 37.8);
        when(facilities.inventory(HOSPITAL, new Bounds(-123, 37, -122, 38))).thenReturn(new Inventory(
                Status.AVAILABLE, "https://carto.nationalmap.gov/structures", NOW, true, List.of(inside, inside, boundary, hole, exterior)));
        mvc.perform(get(PATH).param("alertId", ID).param("category", "HOSPITAL"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.status").value("PARTIAL")).andExpect(jsonPath("$.intersectingRecords").value(2))
                .andExpect(jsonPath("$.warning.sourceUrl").value("https://api.weather.gov/alerts/fixture"))
                .andExpect(jsonPath("$.facilities[0].name").value("Boundary fixture"))
                .andExpect(jsonPath("$.facilities[1].name").value("Interior fixture"));
    }

    @Test void rejectsOversizeAndNoncurrentWarningsWithoutQueryingFacilityDirectory() throws Exception {
        warn("CURRENT", POLYGON.replace("-123", "-129"));
        mvc.perform(get(PATH).param("alertId", ID).param("category", "HOSPITAL"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("BOUNDARY_UNSUPPORTED"))
                .andExpect(jsonPath("$.intersectingRecords").doesNotExist());
        warn("SUPERSEDED", POLYGON);
        mvc.perform(get(PATH).param("alertId", ID).param("category", "FIRE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("WARNING_UNAVAILABLE"));
        mvc.perform(get(PATH).param("alertId", ID).param("category", "SHELTER"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(facilities);
    }

    @Test void unavailableInventoryWithholdsCountWhileAnEmptyQueryProducesZero() throws Exception {
        warn("CURRENT", POLYGON);
        when(facilities.inventory(HOSPITAL, new Bounds(-123, 37, -122, 38))).thenReturn(
                new Inventory(Status.UNAVAILABLE, "https://carto.nationalmap.gov/structures", null, false, List.of()),
                new Inventory(Status.AVAILABLE, "https://carto.nationalmap.gov/structures", NOW, false, List.of()));
        mvc.perform(get(PATH).param("alertId", ID).param("category", "HOSPITAL"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SOURCE_UNAVAILABLE"))
                .andExpect(jsonPath("$.intersectingRecords").doesNotExist());
        mvc.perform(get(PATH).param("alertId", ID).param("category", "HOSPITAL"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("AVAILABLE"))
                .andExpect(jsonPath("$.intersectingRecords").value(0));
    }

    private void warn(String state, String polygon) {
        var event = new IntelligenceEvent(ID, "NWS", "FLOOD", "OFFICIAL_WARNING", "Synthetic NWS polygon",
                "", "Severe", "", "", "en", "Synthetic source", "Alert", state,
                NOW.minusSeconds(10), NOW.minusSeconds(10), NOW.plusSeconds(120), NOW.minusSeconds(10), NOW,
                "Fixture area", "https://api.weather.gov/alerts/fixture",
                new IntelligenceEvent.Shape("Polygon", json.readTree(polygon)), List.of(), List.of(), List.of(), Map.of());
        when(intelligence.snapshot("NWS")).thenReturn(new IntelligenceFeed.Snapshot("NWS", NOW, "PARTIAL", List.of(event), List.of()));
    }

    private static FacilityPoint point(long id, String name, double longitude, double latitude) {
        return new FacilityPoint(id, name, "", longitude, latitude, NOW.minusSeconds(3600));
    }
}
