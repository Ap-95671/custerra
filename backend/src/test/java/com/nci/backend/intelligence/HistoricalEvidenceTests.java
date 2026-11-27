package com.nci.backend.intelligence;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import com.nci.backend.auth.AccountRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc @Transactional
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class HistoricalEvidenceTests {
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired MockMvc mvc;
    @MockitoBean HistoricalEvidence liveService;

    @DynamicPropertySource static void database(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        p.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        p.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
    }

    @Test void archivesOnlySourcePositionsInWindowAndReusesBoundedDatabaseSnapshot() {
        var fixture = new IntelligenceTests();
        var builder = RestClient.builder();
        var upstream = MockRestServiceServer.bindTo(builder).build();
        upstream.expect(requestTo("https://eonet.gsfc.nasa.gov/api/v3/events?status=all&limit=200&start=2024-01-01&end=2024-01-04"))
                .andRespond(withSuccess("""
                        {"events":[{"id":"fixture","title":"Fixture wildfire","link":"https://eonet.gsfc.nasa.gov/api/v3/events/fixture",
                        "closed":"2024-01-15T00:00:00Z","categories":[{"id":"wildfires"}],"geometry":[
                        {"date":"2023-12-25T00:00:00Z","type":"Point","coordinates":[1,2]},
                        {"date":"2024-01-04T23:59:59Z","type":"Point","coordinates":[3,4]},
                        {"date":"2024-01-05T00:00:00Z","type":"Point","coordinates":[5,6]}]}]}
                        """,MediaType.APPLICATION_JSON));
        var service = new HistoricalEvidence(json,jdbc,fixture.clock,fixture.parser(),builder.build(),true,true);
        var from = LocalDate.parse("2024-01-01");
        var through = LocalDate.parse("2024-01-04");
        var result = service.query(from,through);
        assertThat(result.sources()).extracting(HistoricalEvidence.Source::coverage).containsExactly("PARTIAL","OUTSIDE_WINDOW");
        assertThat(result.records()).singleElement().satisfies(event -> {
            assertThat(event.updatedAt()).isEqualTo(Instant.parse("2024-01-04T23:59:59Z"));
            assertThat(event.track()).containsExactly(new IntelligenceEvent.Position(event.updatedAt(),4,3));
            assertThat(event.expiresAt()).isNull();
        });
        assertThat(service.query(from,through)).isEqualTo(result);
        assertThat(jdbc.queryForObject("select count(*) from historical_evidence_window where start_day=? and end_day=?",Integer.class,from,through)).isOne();
        upstream.verify();
    }

    @Test void archiveRouteRequiresSessionAndServesNoStore() throws Exception {
        var from = LocalDate.parse("2024-02-01");
        var through = from.plusDays(1);
        String path = "/api/v1/history/events?from=" + from + "&through=" + through;
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        var username = "archive_" + UUID.randomUUID().toString().substring(0,8);
        accounts.create(username,"synthetic-hash");
        when(liveService.query(from,through)).thenReturn(new HistoricalEvidence.Window(from,through,Instant.now(),
                java.util.List.of(),java.util.List.of()));
        mvc.perform(get(path).with(user(username))).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.from").value(from.toString()));
    }
}
