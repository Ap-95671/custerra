package com.nci.backend.organization;

import com.nci.backend.auth.AccountRepository;
import com.nci.backend.operations.WorkerExecutionStatus;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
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

@SpringBootTest(properties={"custerra.organization-travel.worker-enabled=false","NWS_ENABLED=false","EONET_ENABLED=false"})
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class OrganizationTravelTests {
    @Autowired AccountRepository accounts;
    @Autowired OrganizationService organizations;
    @Autowired OrganizationTravel travel;
    @Autowired WorkerExecutionStatus executions;
    @Autowired JdbcTemplate jdbc;
    @Autowired Clock clock;

    @DynamicPropertySource static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
    }

    @Test void scopedConsentAndLeaseInvalidateAggregateOnRevocation() {
        var owner=accounts.create("travel_"+UUID.randomUUID().toString().replace("-",""),"fixture");
        var outsider=accounts.create("travel_"+UUID.randomUUID().toString().replace("-",""),"fixture");
        try {
            var tenant=organizations.create(owner,"Regional travel").id();
            var other=organizations.create(outsider,"Other workspace").id();
            var portfolio=travel.create(owner,tenant,"Field travel");
            var journey=UUID.randomUUID();
            var privateJourney=UUID.randomUUID();
            addJourney(owner,journey);
            addJourney(outsider,privateJourney);
            var expiry=clock.instant().plus(Duration.ofDays(2));
            assertThatThrownBy(() -> travel.share(owner,tenant,portfolio.id(),privateJourney,expiry)).isInstanceOf(ResponseStatusException.class);
            assertThatThrownBy(() -> travel.export(outsider,tenant,portfolio.id())).isInstanceOf(ResponseStatusException.class);
            assertThatThrownBy(() -> travel.export(outsider,other,portfolio.id())).isInstanceOf(ResponseStatusException.class);

            travel.share(owner,tenant,portfolio.id(),journey,expiry);
            travel.configure(owner,tenant,portfolio.id(),6,Set.of(com.nci.backend.hazard.model.HazardType.FLOOD),true);
            var first=travel.claim();
            assertThat(first.tenant()).isEqualTo(tenant);
            assertThat(first.scope()).containsExactly(journey);
            assertThat(travel.claim()).isNull();
            var evidence=new OrganizationTravel.Summary(clock.instant(),1,1,1,List.of("NWS: PARTIAL"),first.hazards());
            travel.finish(first,evidence);
            assertThat(travel.export(owner,tenant,portfolio.id()).portfolio().needsReview()).isTrue();

            travel.queue(owner,tenant,portfolio.id());
            var inFlight=travel.claim();
            travel.revoke(owner,tenant,portfolio.id(),journey);
            travel.finish(inFlight,evidence);
            var finalPortfolio=travel.export(owner,tenant,portfolio.id()).portfolio();
            assertThat(finalPortfolio.assessment()).isNull();
            assertThat(finalPortfolio.needsReview()).isFalse();
            assertThat(travel.shares(owner,tenant,portfolio.id())).isEmpty();
        } finally {
            jdbc.update("delete from monitored_journey where owner_id in (?,?)",owner,outsider);
            jdbc.update("delete from user_account where id in (?,?)",owner,outsider);
        }
    }

    @Test void scheduledWorkerRecordsExecutionAndPersistsScopedAssessment() {
        var owner=accounts.create("travel_"+UUID.randomUUID().toString().replace("-",""),"fixture");
        try {
            var tenant=organizations.create(owner,"Scheduled travel").id();
            var portfolio=travel.create(owner,tenant,"Field visits");
            var journey=UUID.randomUUID();
            addJourney(owner,journey);
            travel.share(owner,tenant,portfolio.id(),journey,clock.instant().plus(Duration.ofDays(2)));
            travel.configure(owner,tenant,portfolio.id(),6,Set.of(),false);

            new OrganizationTravelWorker(travel,executions,true).run();

            var result=travel.export(owner,tenant,portfolio.id()).portfolio();
            assertThat(result.assessment().registeredJourneys()).isEqualTo(1);
            assertThat(result.assessment().incompleteJourneys()).isEqualTo(1);
            assertThat(result.assessment().sourceCoverage()).containsExactly("EONET: UNAVAILABLE","NWS: UNAVAILABLE");
            assertThat(result.nextRunAt()).isAfter(clock.instant().plus(Duration.ofHours(5)));
            assertThat(executions.snapshot()).anySatisfy(row -> {
                assertThat(row).containsEntry("job","organization_travel").containsEntry("outcome","COMPLETED");
                assertThat(row.get("last_completed_at")).isNotNull();
            });
        } finally {
            jdbc.update("delete from monitored_journey where owner_id=?",owner);
            jdbc.update("delete from user_account where id=?",owner);
        }
    }

    private void addJourney(UUID account,UUID journey) {
        jdbc.update("""
            insert into monitored_journey(id,owner_id,name,status,route,created_at)
            values (?,?,'Fixture','PAUSED',
                '{"points":[{"latitude":38.89,"longitude":-77.03},{"latitude":38.92,"longitude":-77.00}],
                  "corridorKm":10,"days":7,"minMagnitude":4}',?)
            """,journey,account,Timestamp.from(clock.instant()));
    }
}
