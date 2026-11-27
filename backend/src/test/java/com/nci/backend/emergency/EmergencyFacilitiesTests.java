package com.nci.backend.emergency;

import com.nci.backend.hazard.service.GeoDistance;
import com.nci.backend.provider.ProviderException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;
import static com.nci.backend.emergency.EmergencyFacilities.Category.FIRE;
import static com.nci.backend.emergency.EmergencyFacilities.Category.HOSPITAL;
import static com.nci.backend.emergency.EmergencyFacilities.Category.SHELTER;
import static com.nci.backend.emergency.EmergencyFacilities.Status.AVAILABLE;
import static com.nci.backend.emergency.EmergencyFacilities.Status.BUSY;
import static com.nci.backend.emergency.EmergencyFacilities.Status.UNAVAILABLE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class EmergencyFacilitiesTests {
    private static final Instant NOW = Instant.parse("2026-11-25T17:00:00Z");
    private static final EmergencyFacilities.Search BAY = new EmergencyFacilities.Search(HOSPITAL, 378, -1224);
    private static final EmergencyFacilities.Search MILWAUKEE = new EmergencyFacilities.Search(SHELTER, 431, -880);
    private final ObjectMapper json = new ObjectMapper();
    private final RestClient.Builder client = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(client).build();
    private final EmergencyFacilities service = new EmergencyFacilities(Clock.fixed(NOW, ZoneOffset.UTC),
            new GeoDistance(), json, client.build());

    @Test void queryIsFixedAndCachedByCoarseAreaAndFacilityType() {
        server.expect(requestTo(EmergencyFacilities.sourceQuery(BAY)))
                .andExpect(queryParam("geometry", "-122.4,37.8"))
                .andExpect(queryParam("distance", "25000"))
                .andRespond(withSuccess(feed(
                        structure(2, "Farther hospital", 37.9),
                        structure(1, "Nearest hospital", 37.81),
                        structure(1, "Duplicate", 37.81),
                        structure(3, "Outside radius", 38.1)), MediaType.APPLICATION_JSON));

        var result = service.nearby(HOSPITAL, 378, -1224);
        assertThat(result.status()).isEqualTo(AVAILABLE);
        assertThat(result.retrievedAt()).isEqualTo(NOW);
        assertThat(result.facilities()).extracting(EmergencyFacilities.Facility::name)
                .containsExactly("Nearest hospital", "Farther hospital");
        assertThat(result.facilities().getFirst().distanceKm()).isEqualTo(1.1);
        assertThat(result.facilities().getFirst().sourceDate()).isEqualTo(Instant.parse("2020-12-14T00:00:00Z"));
        assertThat(service.nearby(HOSPITAL, 378, -1224)).isEqualTo(result);
        assertThat(service.nearby(FIRE, 378, -1224).status()).isEqualTo(BUSY);
        server.verify();
    }

    @Test void sheltersRequireAnOpenStatusAndRetainTheReportedOpeningDate() {
        var result = service.parse(MILWAUKEE, json.readTree(feed(
                shelter(1, "OPEN", NOW.minusSeconds(700).toEpochMilli()),
                shelter(2, "FULL", NOW.minusSeconds(800).toEpochMilli()),
                shelter(3, "OPEN", NOW.plusSeconds(200).toEpochMilli())
        )), NOW);
        assertThat(result.source()).contains("FEMA");
        assertThat(result.incomplete()).isTrue();
        assertThat(result.facilities()).hasSize(1);
        assertThat(result.facilities().getFirst().sourceDate()).isEqualTo(NOW.minusSeconds(700));
        assertThat(EmergencyFacilities.sourceQuery(MILWAUKEE).toASCIIString())
                .startsWith("https://gis.fema.gov/").contains("shelter_status_code");
    }

    @Test void upstreamFailureBacksOffWithoutReplacingTheResultWithAnEmptySearch() {
        server.expect(requestTo(EmergencyFacilities.sourceQuery(MILWAUKEE))).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        assertThat(service.nearby(SHELTER, 431, -880).status()).isEqualTo(UNAVAILABLE);
        assertThat(service.nearby(SHELTER, 432, -880).status()).isEqualTo(UNAVAILABLE);
        server.verify();
    }

    @Test void inventoryUsesBoundedWgs84EnvelopeAndSharesTheDirectoryBudget() {
        var bounds = new EmergencyFacilities.Bounds(-123, 37, -122, 38);
        var query = EmergencyFacilities.inventoryQuery(new EmergencyFacilities.InventorySearch(HOSPITAL, bounds));
        String limited = feed(structure(1, "Mapped hospital", 37.81)).replaceFirst("\\{", "{\"exceededTransferLimit\":true,");
        server.expect(requestTo(query)).andExpect(queryParam("geometryType", "esriGeometryEnvelope"))
                .andExpect(queryParam("geometry", "-123.0,37.0,-122.0,38.0"))
                .andExpect(queryParam("resultRecordCount", "500"))
                .andRespond(withSuccess(limited, MediaType.APPLICATION_JSON));

        var inventory = service.inventory(HOSPITAL, bounds);
        assertThat(inventory.status()).isEqualTo(AVAILABLE);
        assertThat(inventory.retrievedAt()).isEqualTo(NOW);
        assertThat(inventory.limited()).isTrue();
        assertThat(inventory.points()).singleElement().satisfies(point -> {
            assertThat(point.longitude()).isEqualTo(-122.4);
            assertThat(point.latitude()).isEqualTo(37.81);
        });
        assertThat(service.inventory(HOSPITAL, bounds)).isEqualTo(inventory);
        assertThat(service.nearby(FIRE, 378, -1224).status()).isEqualTo(BUSY);
        assertThatThrownBy(() -> service.inventory(SHELTER, bounds)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new EmergencyFacilities.Bounds(-130, 37, -122, 38)).isInstanceOf(IllegalArgumentException.class);
        server.verify();
    }

    @Test void unsupportedCoordinatesAndUpstreamErrorAreDifferentFromAValidEmptyResult() {
        assertThat(service.parse(BAY, json.readTree(feed()), NOW).facilities()).isEmpty();
        assertThatThrownBy(() -> service.parse(BAY, json.readTree(feed().replace("4326", "3857")), NOW))
                .isInstanceOf(ProviderException.class);
        assertThatThrownBy(() -> service.parse(BAY, json.readTree("{\"error\":{\"code\":499}}"), NOW))
                .isInstanceOf(ProviderException.class);
        assertThatThrownBy(() -> service.parse(BAY, json.readTree(feed(structure(1, "Malformed", 91))), NOW))
                .isInstanceOf(ProviderException.class);
    }

    @Test void publicEndpointRejectsUnboundedCellsAndDoesNotAllowBrowserCaching() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new EmergencyFacilityController(service)).build();
        String path = "/api/v1/intelligence/emergency/facilities";
        mvc.perform(get(path).param("latitudeCell", "901").param("longitudeCell", "-1224").param("category", "HOSPITAL"))
                .andExpect(status().isBadRequest());
        server.expect(requestTo(EmergencyFacilities.sourceQuery(BAY))).andRespond(withSuccess(feed(), MediaType.APPLICATION_JSON));
        mvc.perform(get(path).param("latitudeCell", "378").param("longitudeCell", "-1224").param("category", "HOSPITAL"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.status").value("AVAILABLE")).andExpect(jsonPath("$.facilities").isEmpty());
        server.verify();
    }

    private static String feed(String... rows) {
        return "{\"spatialReference\":{\"wkid\":4326},\"features\":[" + String.join(",", rows) + "]}";
    }

    private static String structure(int id, String name, double latitude) {
        return """
                {"attributes":{"objectid":%d,"name":"%s","address":"100 Example Ave","city":"San Francisco","state":"CA","loaddate":1607904000000},
                 "geometry":{"x":-122.4,"y":%s}}
                """.formatted(id, name, latitude);
    }

    private static String shelter(int id, String status, long opened) {
        return """
                {"attributes":{"shelter_id":%d,"shelter_name":"Example shelter","address_1":"100 Example Ave","city":"Milwaukee",
                 "shelter_status_code":"%s","shelter_open_date":%d},"geometry":{"x":-88.0,"y":43.1}}
                """.formatted(id, status, opened);
    }
}
