package com.nci.backend.organization;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.nci.backend.auth.AccountRepository;
import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.intelligence.IntelligenceFeed.Snapshot;
import com.nci.backend.intelligence.IntelligenceService;
import java.time.Clock;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties="custerra.organization-reports.enabled=false")
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class OrganizationReportTests {
    @Autowired AccountRepository accounts;
    @Autowired OrganizationService organizations;
    @Autowired OrganizationReportService reports;
    @Autowired JdbcTemplate jdbc;
    @Autowired Clock clock;
    @MockitoBean IntelligenceService intelligence;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url", () -> System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username", () -> System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password", () -> System.getenv("TEST_DB_PASSWORD"));
    }

    @Test
    void schedulesLeaseRealAssetSnapshotsAndKeepExportsInsideTheTenant() throws Exception {
        var owner = account();
        var otherOwner = account();
        try {
            var tenant = organizations.create(owner,"Western inventory").id();
            var other = organizations.create(otherOwner,"Eastern inventory").id();
            var asset = organizations.saveAsset(owner,tenant,null,"Western office",38.9,-77.03,20);
            organizations.saveAsset(otherOwner,other,null,"Eastern office",28.5,77.2,20);
            reports.configure(owner,tenant,6,Set.of(HazardType.FLOOD));
            var requested = reports.enqueue(owner,tenant);
            assertThat(reports.enqueue(owner,tenant)).isEqualTo(requested);
            assertThatThrownBy(() -> reports.overview(otherOwner,tenant)).isInstanceOf(ResponseStatusException.class);
            assertThatThrownBy(() -> reports.download(owner,tenant,requested)).isInstanceOf(ResponseStatusException.class);

            var snapshots = List.of(new Snapshot("NWS",null,"UNAVAILABLE",List.of(),List.of("PROVIDER_TIMEOUT")));
            when(intelligence.snapshots()).thenReturn(snapshots);
            when(intelligence.nearby(eq(snapshots),eq(38.9),eq(-77.03),eq(20d),eq(7)))
                .thenReturn(new IntelligenceService.Response(clock.instant(),"UNAVAILABLE",List.of(),snapshots,List.of(),List.of()));
            OrganizationReportService.Job job;
            try (var executor = Executors.newFixedThreadPool(2)) {
                var left = executor.submit(reports::claim);
                var right = executor.submit(reports::claim);
                var first = left.get();
                var second = right.get();
                assertThat(first == null).isNotEqualTo(second == null);
                job = first==null?second:first;
            }
            assertThat(job.tenant()).isEqualTo(tenant);
            assertThat(job.assets()).containsExactly(asset);
            jdbc.update("update organization_asset_report set lease_until=now()-interval '1 second' where id=?",requested);
            var recovered = reports.claim();
            assertThat(recovered.id()).isEqualTo(requested);
            assertThat(recovered.lease()).isNotEqualTo(job.lease());
            var result = reports.assess(recovered,intelligence);
            reports.finish(job,result);
            assertThat(reports.overview(owner,tenant).reports().getFirst().status()).isEqualTo("RUNNING");
            reports.finish(recovered,result);
            var exported = reports.download(owner,tenant,requested);
            assertThat(exported.assets()).extracting(OrganizationReportService.Result::name).containsExactly("Western office");
            assertThat(exported.hazardTypes()).containsExactly("FLOOD");
            assertThat(exported.sources().getFirst().limitations()).containsExactly("PROVIDER_TIMEOUT");
            assertThat(exported.assets().getFirst().matchedRecords()).isZero();
            assertThatThrownBy(() -> reports.download(otherOwner,other,requested)).isInstanceOf(ResponseStatusException.class);

            jdbc.update("update organization_report_schedule set next_run_at=now()-interval '1 minute' where organization_id=?",tenant);
            reports.scheduleDue();
            reports.scheduleDue();
            var list = reports.overview(owner,tenant);
            assertThat(list.reports()).hasSize(2);
            assertThat(list.reports().getFirst().trigger()).isEqualTo("SCHEDULED");
            assertThat(list.schedule().nextRunAt()).isAfter(clock.instant().plusSeconds(21_000));
        } finally {
            jdbc.update("delete from user_account where id in (?,?)",owner,otherOwner);
        }
    }

    private UUID account() { return accounts.create("report_"+UUID.randomUUID().toString().replace("-",""),"fixture-only"); }
}
