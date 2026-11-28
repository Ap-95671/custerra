package com.nci.backend.b2b;

import com.nci.backend.auth.AccountRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class BillingEntitlementsTests {
    @Autowired AccountRepository accounts;
    @Autowired ApiClientService api;
    @Autowired BillingEntitlements billing;
    @Autowired JdbcTemplate jdbc;
    @Autowired Clock clock;

    @DynamicPropertySource static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
    }

    @Test void liveSuspensionLeavesMeasuredSandboxUsageAndDraftsIndependent() {
        var owner=accounts.create("entitle_"+UUID.randomUUID().toString().replace("-",""),"fixture");
        try {
            var live=api.create(owner,"Live fixture",Set.of("nearby"));
            var admission=api.admit(live.apiKey(),"nearby",ApiClientService.Environment.LIVE);
            api.finish(admission,200,10);
            var org=admission.organizationId();
            billing.changeSubscription(org,ApiClientService.Environment.LIVE,"SUSPENDED");
            assertThatThrownBy(() -> api.admit(live.apiKey(),"nearby",ApiClientService.Environment.LIVE))
                .isInstanceOfSatisfying(ResponseStatusException.class, error -> assertThat(error.getStatusCode().value()).isEqualTo(403));
            assertThat(billing.subscription(org,ApiClientService.Environment.SANDBOX)).isEqualTo("ACTIVE");
            assertThat(api.usage(owner).requestsToday()).isEqualTo(1);
            assertThat(jdbc.queryForObject("select count(*) from api_entitlement_audit where organization_id=?",Integer.class,org)).isEqualTo(1);
            var today=LocalDate.now(clock.withZone(ZoneOffset.UTC));
            jdbc.update("insert into api_usage_bucket values (?,?, 'DAY',3)",org,java.sql.Timestamp.from(today.minusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC)));
            var invoice=billing.draft(org,ApiClientService.Environment.LIVE,today.minusDays(1),today);
            assertThat(invoice.admittedRequests()).isEqualTo(3);
            assertThat(billing.draft(org,ApiClientService.Environment.LIVE,today.minusDays(1),today)).isEqualTo(invoice);
            assertThat(billing.draft(org,ApiClientService.Environment.SANDBOX,today.minusDays(1),today).admittedRequests()).isZero();
        } finally {
            jdbc.update("delete from api_organization where owner_id=?",owner);
            jdbc.update("delete from user_account where id=?",owner);
        }
    }
}
