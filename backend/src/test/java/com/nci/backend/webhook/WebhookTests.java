package com.nci.backend.webhook;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.nci.backend.auth.AccountRepository;
import com.nci.backend.organization.OrganizationService;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties={"CUSTERRA_WEBHOOK_ENABLED=true","CUSTERRA_WEBHOOK_POLLING=false","CUSTERRA_WEBHOOK_HOSTS=hooks.example.org"})
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS", matches="true")
class WebhookTests {
    @Autowired WebhookService service;
    @Autowired WebhookWorker worker;
    @Autowired AccountRepository accounts;
    @Autowired OrganizationService orgs;
    @Autowired JdbcTemplate jdbc;
    @Autowired MutableClock clock;
    @Autowired MockMvc mvc;
    @Autowired UserDetailsService users;
    @Autowired ObjectMapper json;
    @MockitoBean WebhookTransport transport;
    UUID owner, admin, tenant;
    String ownerName, adminName, base;

    @DynamicPropertySource static void configuration(DynamicPropertyRegistry values) {
        values.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        values.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        values.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
        var material=new byte[32]; new SecureRandom().nextBytes(material);
        String master=Base64.getEncoder().encodeToString(material);
        values.add("CUSTERRA_WEBHOOK_MASTER_KEY",()->master);
    }
    @TestConfiguration static class TestClock {
        @Bean @Primary MutableClock webhookTestClock() { return new MutableClock(); }
    }
    static final class MutableClock extends Clock {
        private volatile Instant now=Instant.parse("2026-11-27T07:00:00Z");
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return Clock.fixed(now,zone); }
        public Instant instant() { return now; }
        void advance(long seconds) { now=now.plusSeconds(seconds); }
    }
    @BeforeEach void fixture() {
        ownerName="hook_"+UUID.randomUUID().toString().replace("-","");
        adminName="hook_"+UUID.randomUUID().toString().replace("-","");
        owner=accounts.create(ownerName,"unused");
        admin=accounts.create(adminName,"unused");
        orgs.create(owner,"Webhook fixture");
        tenant=jdbc.queryForObject("select id from workspace_organization where owner_id=?",UUID.class,owner);
        base="/api/v1/organizations/"+tenant+"/developer/webhooks";
    }
    @AfterEach void cleanup() {
        jdbc.update("delete from user_account where id in (?,?)",owner,admin);
    }

    @Test void verifiedAssetWebhookUsesStableDeliveryAndDoesNotSendCoordinates() throws Exception {
        var endpoint=verifyNew(owner);
        byte[][] firstBody=new byte[1][];
        String[] firstDelivery=new String[1];
        when(transport.exchange(any(),anyMap(),any(byte[].class))).thenAnswer(call -> {
            Map<String,String> headers=call.getArgument(1);
            byte[] body=call.getArgument(2);
            var payload=json.readTree(body);
            assertThat(payload.path("eventType").stringValue()).isEqualTo("ASSET_CREATED");
            assertThat(payload.path("data").size()).isEqualTo(1);
            assertThat(payload.path("data").has("assetId")).isTrue();
            assertThat(headers.get("Custerra-Signature")).isEqualTo(WebhookCrypto.sign(endpoint.secret(),
                Instant.ofEpochSecond(Long.parseLong(headers.get("Custerra-Timestamp"))),
                UUID.fromString(headers.get("Custerra-Delivery")),1,body));
            if (firstBody[0]==null) {
                firstBody[0]=body; firstDelivery[0]=headers.get("Custerra-Delivery");
                return new WebhookTransport.Response(503,new byte[0]);
            }
            assertThat(body).isEqualTo(firstBody[0]);
            assertThat(headers.get("Custerra-Delivery")).isEqualTo(firstDelivery[0]);
            return new WebhookTransport.Response(204,new byte[0]);
        });
        orgs.saveAsset(owner,tenant,null,"Private site",12,40,25);
        assertThat(worker.runOne()).isTrue();
        var rows=service.history(owner,tenant,endpoint.endpoint().id());
        assertThat(rows).singleElement().satisfies(row->assertThat(row.state()).isEqualTo("PENDING"));
        assertThat(worker.runOne()).isFalse();
        clock.advance(16);
        try (var pool=Executors.newFixedThreadPool(2)) {
            var a=pool.submit(worker::runOne);
            var b=pool.submit(worker::runOne);
            assertThat(List.of(a.get(5,TimeUnit.SECONDS),b.get(5,TimeUnit.SECONDS))).containsExactlyInAnyOrder(true,false);
        }
        assertThat(service.history(owner,tenant,endpoint.endpoint().id())).singleElement().satisfies(row->{
            assertThat(row.state()).isEqualTo("DELIVERED");
            assertThat(service.attempts(owner,tenant,endpoint.endpoint().id(),row.id())).extracting(WebhookService.Attempt::result)
                .containsExactly("DELIVERED","TEMPORARY_HTTP");
        });
    }

    @Test void testEventDeadLetterAndReplayUseRotatedSecretWithoutDuplicatingTheDelivery() throws Exception {
        var endpoint=verifyNew(owner);
        UUID id=endpoint.endpoint().id(), request=UUID.randomUUID();
        var queued=service.enqueueTest(owner,tenant,id,request);
        assertThat(service.enqueueTest(owner,tenant,id,request)).isEqualTo(queued);
        when(transport.exchange(any(),anyMap(),any(byte[].class))).thenReturn(new WebhookTransport.Response(302,new byte[0]));
        worker.runOne();
        assertThat(service.history(owner,tenant,id).getFirst().state()).isEqualTo("DEAD");
        var rotated=service.rotate(owner,tenant,id);
        assertThat(rotated.secret()).isNotEqualTo(endpoint.secret());
        when(transport.exchange(any(),anyMap(),any(byte[].class))).thenAnswer(call -> {
            Map<String,String> headers=call.getArgument(1);
            assertThat(headers.get("Custerra-Delivery")).isEqualTo(queued.id().toString());
            assertThat(headers.get("Custerra-Key-Version")).isEqualTo("2");
            assertThat(headers.get("Custerra-Signature")).isEqualTo(WebhookCrypto.sign(rotated.secret(),clock.instant(),queued.id(),2,call.getArgument(2)));
            return new WebhookTransport.Response(200,new byte[0]);
        });
        service.replay(owner,tenant,id,queued.id());
        worker.runOne();
        assertThat(service.history(owner,tenant,id)).singleElement().satisfies(row->{
            assertThat(row.state()).isEqualTo("DELIVERED");
            assertThat(row.replays()).isEqualTo(1);
            assertThat(row.attempts()).isEqualTo(2);
        });
    }

    @Test void revokedOrDemotedIssuerCannotSendWhileTenantQuotaDelaysPendingWork() throws Exception {
        mvc.perform(get(base).with(user(users.loadUserByUsername(adminName)))).andExpect(status().isNotFound());
        jdbc.update("insert into organization_member values (?,?,'ADMIN',now())",tenant,admin);
        var endpoint=verifyNew(admin);
        UUID id=endpoint.endpoint().id();
        service.enqueueTest(owner,tenant,id,UUID.randomUUID());
        jdbc.update("insert into webhook_daily_budget values (?,?,120)",tenant,clock.instant().atOffset(ZoneOffset.UTC).toLocalDate());
        clearInvocations(transport);
        assertThat(worker.runOne()).isTrue();
        verifyNoInteractions(transport);
        assertThat(service.history(owner,tenant,id).getFirst().state()).isEqualTo("PENDING");
        mvc.perform(patch("/api/v1/organizations/"+tenant+"/members/"+admin)
            .with(user(users.loadUserByUsername(ownerName))).with(csrf()).contentType("application/json")
            .content("{\"role\":\"VIEWER\"}")).andExpect(status().isNoContent());
        assertThat(service.list(owner,tenant).endpoints().getFirst().state()).isEqualTo("REVOKED");
        assertThat(service.history(owner,tenant,id).getFirst().state()).isEqualTo("CANCELLED");
        clock.advance(86_400);
        assertThat(worker.runOne()).isFalse();
        verifyNoInteractions(transport);
        mvc.perform(get(base).with(user(users.loadUserByUsername(adminName)))).andExpect(status().isForbidden());
    }

    @Test void verifiesPublicOriginOwnershipAndTimesOutChallengeBeforeNetwork() throws Exception {
        mvc.perform(post(base).with(user(users.loadUserByUsername(ownerName))).contentType("application/json")
            .content("{\"destination\":\"https://hooks.example.org/events\",\"subscriptions\":[\"ASSET_UPDATED\"]}"))
            .andExpect(status().isForbidden());
        var endpoint=service.register(owner,tenant,"https://hooks.example.org/expired",Set.of(WebhookOutbox.Event.ASSET_UPDATED));
        clock.advance(1801);
        assertThat(service.verify(owner,tenant,endpoint.endpoint().id()).status()).isEqualTo("EXPIRED");
        verifyNoInteractions(transport);
        var renewed=service.renew(owner,tenant,endpoint.endpoint().id());
        clock.advance(11);
        when(transport.exchange(any(),anyMap(),isNull())).thenReturn(new WebhookTransport.Response(200,renewed.token().getBytes(StandardCharsets.US_ASCII)));
        assertThat(service.verify(owner,tenant,endpoint.endpoint().id()).verified()).isTrue();
        mvc.perform(get(base).with(user(users.loadUserByUsername(ownerName))))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(jsonPath("$.endpoints[0].secret").doesNotExist());
        service.enqueueTest(owner,tenant,endpoint.endpoint().id(),UUID.randomUUID());
        service.revoke(owner,tenant,endpoint.endpoint().id());
        clearInvocations(transport);
        assertThat(worker.runOne()).isFalse();
        verifyNoInteractions(transport);
    }

    private WebhookService.Issued verifyNew(UUID actor) throws Exception {
        var endpoint=service.register(actor,tenant,"https://hooks.example.org/events",Set.of(WebhookOutbox.Event.ASSET_CREATED));
        when(transport.exchange(eq(java.net.URI.create("https://hooks.example.org"+endpoint.challenge().path())),anyMap(),isNull()))
            .thenReturn(new WebhookTransport.Response(200,endpoint.challenge().token().getBytes(StandardCharsets.US_ASCII)));
        assertThat(service.verify(actor,tenant,endpoint.endpoint().id()).verified()).isTrue();
        return endpoint;
    }
}
