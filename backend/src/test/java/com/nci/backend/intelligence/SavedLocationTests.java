package com.nci.backend.intelligence;
import java.time.*;
import java.util.*;
import com.nci.backend.auth.AccountRepository;
import com.nci.backend.alert.PushFixtures;
import com.nci.backend.alert.dto.NotificationPreference;
import com.nci.backend.alert.provider.PushGateway;
import com.nci.backend.alert.repository.AlertRepository;
import com.nci.backend.alert.repository.DeliveryRepository;
import com.nci.backend.alert.repository.PushSubscriptionRepository;
import com.nci.backend.alert.service.NotificationDispatcher;
import com.nci.backend.alert.service.NotificationService;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.ObjectMapper;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
@SpringBootTest @AutoConfigureMockMvc @Transactional
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class SavedLocationTests {
    @Autowired org.springframework.security.core.userdetails.UserDetailsService users;

    private org.springframework.test.web.servlet.request.RequestPostProcessor accountUser(String username) {
        return user(users.loadUserByUsername(username));
    }

    @Autowired MockMvc mvc;@Autowired AccountRepository accounts;@Autowired ObjectMapper json;@Autowired JdbcTemplate jdbc;
    @Autowired SavedLocationRepository locations;
    @Autowired NotificationService notifications;
    @Autowired DeliveryRepository deliveries;
    @Autowired AlertRepository alerts;
    @Autowired PushSubscriptionRepository subscriptions;
    @Autowired TransactionTemplate transactions;
    @MockitoBean IntelligenceService intelligence;
    @MockitoBean PushGateway push;
    @DynamicPropertySource static void database(DynamicPropertyRegistry p){p.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));p.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));p.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));}
    String owner,other;
    @BeforeEach void users(){owner="place_"+UUID.randomUUID().toString().replace("-","").substring(0,12);other="other_"+UUID.randomUUID().toString().replace("-","").substring(0,12);accounts.create(owner,"fixture-not-used-for-login");accounts.create(other,"fixture-not-used-for-login");}
    String create()throws Exception{return json.readTree(mvc.perform(post("/api/v1/locations").with(accountUser(owner)).with(csrf()).contentType("application/json").content("{\"name\":\"Fixture destination\",\"latitude\":0,\"longitude\":0,\"radiusKm\":100,\"days\":7}")).andExpect(status().isCreated()).andExpect(jsonPath("$.monitoringOptIn").value(false)).andReturn().getResponse().getContentAsString()).get("id").asText();}
    @Test void ownershipCsrfAndDeletionAreEnforced()throws Exception{
        mvc.perform(get("/api/v1/locations")).andExpect(status().isUnauthorized());mvc.perform(post("/api/v1/locations").with(accountUser(owner)).contentType("application/json").content("{}")).andExpect(status().isForbidden());String id=create();
        for(String suffix:List.of("","/history"))mvc.perform(get("/api/v1/locations/"+id+suffix).with(accountUser(other))).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/locations/"+id+"/check").with(accountUser(other)).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/locations/"+id).with(accountUser(other)).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/locations/"+id+"/monitoring").with(accountUser(owner)).with(csrf()).contentType("application/json").content("{\"enabled\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.monitoringOptIn").value(true));
        mvc.perform(delete("/api/v1/locations/"+id).with(accountUser(owner)).with(csrf())).andExpect(status().isNoContent());verifyNoInteractions(intelligence);
    }
    IntelligenceService.Response response(String severity){
        var fixture=new IntelligenceTests();var event=fixture.parser().parseNws(json.readTree(fixture.nws("","{\"type\":\"Point\",\"coordinates\":[0,0]}").replace("Severe",severity)),IntelligenceTests.NOW).items().getFirst();
        return new IntelligenceService.Response(IntelligenceTests.NOW,"PARTIAL",List.of(new IntelligenceService.Item(event,"CURRENT",new SpatialGeometry.LocationMatch(true,0.,"FIXTURE"))),List.of(new IntelligenceFeed.Snapshot("NWS",IntelligenceTests.NOW,"PARTIAL",List.of(),List.of("Fixture"))),List.of(),List.of("Fixture evidence"));
    }
    @Test void baselineRevisionsAndFailedSourcePreservationAreDurable()throws Exception{
        String id=create();when(intelligence.nearby(0,0,100,7)).thenReturn(response("Severe"));
        mvc.perform(post("/api/v1/locations/"+id+"/check").with(accountUser(owner)).with(csrf())).andExpect(status().isOk()).andExpect(jsonPath("$.changes.length()").value(0));
        when(intelligence.nearby(0,0,100,7)).thenReturn(response("Extreme"));
        mvc.perform(post("/api/v1/locations/"+id+"/check").with(accountUser(owner)).with(csrf())).andExpect(status().isOk()).andExpect(jsonPath("$.changes[0].type").value("UPDATED_EVIDENCE"));
        var unavailable=new IntelligenceService.Response(Instant.now(),"UNAVAILABLE",List.of(),List.of(new IntelligenceFeed.Snapshot("NWS",null,"UNAVAILABLE",List.of(),List.of("Fixture timeout"))),List.of(),List.of());when(intelligence.nearby(0,0,100,7)).thenReturn(unavailable);
        mvc.perform(post("/api/v1/locations/"+id+"/check").with(accountUser(owner)).with(csrf())).andExpect(status().isOk()).andExpect(jsonPath("$.changes.length()").value(0));when(intelligence.nearby(0,0,100,7)).thenReturn(response("Extreme"));
        mvc.perform(post("/api/v1/locations/"+id+"/check").with(accountUser(owner)).with(csrf())).andExpect(status().isOk()).andExpect(jsonPath("$.changes.length()").value(0));
        mvc.perform(get("/api/v1/locations/"+id+"/history").with(accountUser(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(4));
        mvc.perform(delete("/api/v1/locations/"+id).with(accountUser(owner)).with(csrf())).andExpect(status().isNoContent());assertThat(jdbc.queryForObject("select count(*) from saved_location_check where location_id=?",Integer.class,UUID.fromString(id))).isZero();
    }
    @Test void missingCoordinatesAndTwentyLocationBoundAreRejected()throws Exception{
        mvc.perform(post("/api/v1/locations").with(accountUser(owner)).with(csrf()).contentType("application/json").content("{\"name\":\"Missing coordinates\",\"radiusKm\":100,\"days\":7}")).andExpect(status().isBadRequest());
        for(int i=0;i<20;i++)create();mvc.perform(post("/api/v1/locations").with(accountUser(owner)).with(csrf()).contentType("application/json").content("{\"name\":\"Overflow\",\"latitude\":0,\"longitude\":0,\"radiusKm\":100,\"days\":7}")).andExpect(status().isConflict());
    }

    @Test void ownedPlacePreferencesProduceOneFreshMatchingInboxNotice() throws Exception {
        String id = create();
        String settings = """
                {"name":"Updated private place","radiusKm":100,"days":7,"notificationsOptIn":true,
                 "hazardTypes":["FLOOD"],"minimumSeverity":"CRITICAL"}
                """;
        mvc.perform(patch("/api/v1/locations/" + id).with(accountUser(other)).with(csrf()).contentType("application/json").content(settings))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/locations/" + id).with(accountUser(owner)).with(csrf()).contentType("application/json").content(settings))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Updated private place"));
        when(intelligence.nearby(0, 0, 100, 7)).thenReturn(fresh("Minor"), fresh("Severe"), fresh("Extreme"), fresh("Extreme"));
        for (int i = 0; i < 4; i++) {
            mvc.perform(post("/api/v1/locations/" + id + "/check").with(accountUser(owner)).with(csrf())).andExpect(status().isOk());
        }
        mvc.perform(get("/api/v1/notifications").with(accountUser(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/v1/notifications").param("includePlaces", "true").with(accountUser(owner))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].locationNotice.locationId").value(id))
                .andExpect(jsonPath("$[0].locationNotice.sourceSeverity").value("Extreme"))
                .andExpect(jsonPath("$[0].deliveries.length()").value(0));
        mvc.perform(get("/api/v1/notifications").param("includePlaces", "true").with(accountUser(other))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(delete("/api/v1/locations/" + id).with(accountUser(owner)).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/notifications").param("includePlaces", "true").with(accountUser(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    private final Instant deliveryTime = Instant.parse("2026-11-25T17:00:00Z");
    private final Clock deliveryClock = Clock.fixed(deliveryTime, ZoneOffset.UTC);

    @Test void scheduledPushUsesTimezoneAndCriticalOptInWithoutRepeatingNotices() throws Exception {
        String id = create();
        UUID account = enableBrowser(id, """
                {"enabled":true,"quietHours":{"start":"22:00","end":"07:00","zoneId":"Asia/Kolkata"},"allowCriticalDuringQuietHours":true}
                """);
        var service = new SavedLocationService(locations, intelligence, notifications, transactions, deliveryClock, true, 60_000);
        when(intelligence.nearby(0, 0, 100, 7)).thenReturn(fresh("Minor", deliveryTime),
                fresh("Severe", deliveryTime), fresh("Extreme", deliveryTime), fresh("Extreme", deliveryTime));
        service.monitor();
        assertThat(alerts.list(account, 0, true)).isEmpty();
        scheduledAgain(service, id);
        assertThat(alerts.list(account, 0, true)).singleElement().satisfies(item -> assertThat(item.deliveries()).isEmpty());
        scheduledAgain(service, id);
        scheduledAgain(service, id);
        var items = alerts.list(account, 0, true);
        assertThat(items).hasSize(2);
        var critical = items.stream().filter(item -> "Extreme".equals(item.locationNotice().sourceSeverity())).findFirst().orElseThrow();
        assertThat(critical.deliveries()).singleElement().satisfies(delivery -> assertThat(delivery.status()).isEqualTo("PENDING"));
        when(push.configured()).thenReturn(true);
        when(push.send(any(), anyString(), anyString(), anyInt())).thenReturn(PushGateway.Result.sent());
        var worker = dispatcher(deliveryClock);
        worker.dispatch();
        worker.dispatch();
        var payload = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(push).send(any(), payload.capture(), eq(critical.id().toString().replace("-", "")), eq(120));
        assertThat(payload.getValue()).contains("Custerra alert", deliveryTime.plusSeconds(120).toString())
                .doesNotContain("Fixture destination", "NWS", "coordinates");
        assertThat(alerts.find(account, critical.id()).orElseThrow().deliveries().getFirst().status()).isEqualTo("SENT");
    }

    @Test void expiredAndDisabledPlacePushStaysInInboxWithoutSending() throws Exception {
        String id = create();
        UUID account = enableBrowser(id, """
                {"enabled":true,"quietHours":null,"allowCriticalDuringQuietHours":false}
                """);
        var service = new SavedLocationService(locations, intelligence, notifications, transactions, deliveryClock, false, 60_000);
        when(intelligence.nearby(0, 0, 100, 7)).thenReturn(fresh("Minor", deliveryTime), fresh("Severe", deliveryTime), fresh("Extreme", deliveryTime));
        service.check(account, UUID.fromString(id));
        service.check(account, UUID.fromString(id));
        when(push.configured()).thenReturn(true);
        dispatcher(Clock.offset(deliveryClock, Duration.ofMinutes(2))).dispatch();
        assertThat(alerts.list(account, 0, true)).singleElement().satisfies(item ->
                assertThat(item.deliveries().getFirst().lastError()).isEqualTo("WARNING_DELIVERY_EXPIRED"));
        service.check(account, UUID.fromString(id));
        mvc.perform(patch("/api/v1/locations/" + id + "/monitoring").with(accountUser(owner)).with(csrf())
                .contentType("application/json").content("{\"enabled\":false}")).andExpect(status().isOk());
        dispatcher(deliveryClock).dispatch();
        assertThat(alerts.list(account, 0, true)).hasSize(2).anySatisfy(item ->
                assertThat(item.deliveries().getFirst().lastError()).isEqualTo("PREFERENCE_DISABLED"));
        verify(push, never()).send(any(), anyString(), anyString(), anyInt());
    }

    @Test void invalidQuietHoursAndForeignChangesAreRejected() throws Exception {
        String id = create();
        var invalid = placeSettings("""
                {"enabled":true,"quietHours":{"start":"22:00","end":"22:00","zoneId":"Mars/Capital"},"allowCriticalDuringQuietHours":true}
                """);
        mvc.perform(patch("/api/v1/locations/" + id).with(accountUser(owner)).with(csrf())
                .contentType("application/json").content(invalid)).andExpect(status().isBadRequest());
        var valid = placeSettings("""
                {"enabled":true,"quietHours":{"start":"22:00","end":"07:00","zoneId":"UTC"},"allowCriticalDuringQuietHours":false}
                """);
        mvc.perform(patch("/api/v1/locations/" + id).with(accountUser(other)).with(csrf())
                .contentType("application/json").content(valid)).andExpect(status().isNotFound());
    }

    @Test void matchedSachetNoticeUsesItsOwnEvidenceAndAnObservedCancellationSuppressesBrowserDelivery() throws Exception {
        String id = create();
        UUID account = enableBrowser(id, """
                {"enabled":true,"quietHours":null,"allowCriticalDuringQuietHours":false}
                """);
        var service = new SavedLocationService(locations, intelligence, notifications, transactions, deliveryClock, false, 60_000);
        var later = new SavedLocationService(locations, intelligence, notifications, transactions,
                Clock.offset(deliveryClock, Duration.ofSeconds(15)), false, 60_000);
        when(intelligence.nearby(0, 0, 100, 7)).thenReturn(
                sachet("Minor", "CURRENT"), sachet("Extreme", "CURRENT"), sachet("Extreme", "CANCELLED"));
        service.check(account, UUID.fromString(id));
        service.check(account, UUID.fromString(id));
        later.check(account, UUID.fromString(id));
        when(push.configured()).thenReturn(true);
        dispatcher(Clock.offset(deliveryClock, Duration.ofSeconds(15))).dispatch();
        assertThat(alerts.list(account, 0, true)).singleElement().satisfies(item -> {
            assertThat(item.locationNotice().source()).isEqualTo("SACHET");
            assertThat(item.locationNotice().sourceUrl()).startsWith("https://sachet.ndma.gov.in/");
            assertThat(item.deliveries().getFirst().status()).isEqualTo("CANCELLED");
            assertThat(item.deliveries().getFirst().lastError()).isEqualTo("WARNING_NO_LONGER_CURRENT");
        });
        verify(push, never()).send(any(), anyString(), anyString(), anyInt());
    }

    private IntelligenceService.Response sachet(String severity, String state) {
        var original = fresh(severity, deliveryTime);
        var item = original.items().getFirst();
        var tree = (tools.jackson.databind.node.ObjectNode) json.valueToTree(item.event());
        tree.put("source", "SACHET").put("sourceUrl", "https://sachet.ndma.gov.in/").put("status", state);
        var event = json.treeToValue(tree, IntelligenceEvent.class);
        return new IntelligenceService.Response(deliveryTime, "PARTIAL",
                List.of(new IntelligenceService.Item(event, state, item.spatial())),
                List.of(new IntelligenceFeed.Snapshot("SACHET", deliveryTime, "PARTIAL", List.of(), List.of())),
                List.of(), List.of());
    }

    private UUID enableBrowser(String id, String preferences) throws Exception {
        mvc.perform(patch("/api/v1/locations/" + id).with(accountUser(owner)).with(csrf())
                .contentType("application/json").content(placeSettings(preferences)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pushPreferences.enabled").value(true));
        mvc.perform(patch("/api/v1/locations/" + id + "/monitoring").with(accountUser(owner)).with(csrf())
                .contentType("application/json").content("{\"enabled\":true}")).andExpect(status().isOk());
        UUID account = jdbc.queryForObject("select id from user_account where username=?", UUID.class, owner);
        var defaults = NotificationPreference.defaults();
        alerts.preferences(account, new NotificationPreference(true, true, defaults.hazardTypes(), defaults.minimumSeverity(), true));
        var keys = PushFixtures.keys();
        subscriptions.save(account, "https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID(), keys.publicKey(), keys.auth());
        return account;
    }

    private String placeSettings(String preferences) {
        return """
                {"name":"Fixture destination","radiusKm":100,"days":7,"notificationsOptIn":true,
                 "hazardTypes":["FLOOD"],"minimumSeverity":"UNKNOWN","pushPreferences":%s}
                """.formatted(preferences);
    }

    private void scheduledAgain(SavedLocationService service, String id) {
        jdbc.update("update saved_location set last_attempt_at=? where id=?",
                java.sql.Timestamp.from(deliveryTime.minusSeconds(61)), UUID.fromString(id));
        service.monitor();
    }

    private NotificationDispatcher dispatcher(Clock clock) {
        return new NotificationDispatcher(deliveries, alerts, subscriptions, push, transactions, clock, json);
    }

    private IntelligenceService.Response fresh(String severity) {
        return fresh(severity, Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
    }

    private IntelligenceService.Response fresh(String severity, Instant now) {
        var fixture = new IntelligenceTests();
        var input = fixture.nws("", "{\"type\":\"Point\",\"coordinates\":[0,0]}")
                .replace("2026-11-04T10:00:00Z", now.minusSeconds(3600).toString())
                .replace("2026-11-04T11:00:00Z", now.minusSeconds(1800).toString())
                .replace("2026-11-04T13:00:00Z", now.plusSeconds(120).toString()).replace("Severe", severity);
        var snapshot = fixture.parser().parseNws(json.readTree(input), now);
        var evidence = snapshot.items().stream().map(event -> new IntelligenceService.Item(event, "CURRENT",
                new SpatialGeometry.LocationMatch(true, 0., "FIXTURE"))).toList();
        var source = new IntelligenceFeed.Snapshot("NWS", now, "PARTIAL", List.of(), List.of());
        return new IntelligenceService.Response(now, "PARTIAL", evidence, List.of(source), List.of(), List.of());
    }
}
