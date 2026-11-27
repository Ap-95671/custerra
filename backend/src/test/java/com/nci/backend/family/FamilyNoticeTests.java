package com.nci.backend.family;

import com.nci.backend.alert.dto.NotificationPreference;
import com.nci.backend.alert.provider.PushGateway;
import com.nci.backend.alert.repository.AlertRepository;
import com.nci.backend.alert.repository.PushSubscriptionRepository.Subscription;
import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.hazard.model.SeverityLevel;
import com.nci.backend.journey.FeatureFixtures;
import com.nci.backend.monitoring.dto.JourneyNotice;
import com.nci.backend.monitoring.service.JourneyNoticeService;
import java.time.Clock;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class FamilyNoticeTests {
    @Autowired JdbcTemplate jdbc;
    @Autowired FamilyNoticeService family;
    @Autowired FamilyNoticePush worker;
    @Autowired FamilyService contacts;
    @Autowired JourneyNoticeService notices;
    @Autowired AlertRepository alerts;
    @Autowired ObjectMapper json;
    @Autowired Clock clock;
    @MockitoBean PushGateway gateway;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url", () -> System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username", () -> System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password", () -> System.getenv("TEST_DB_PASSWORD"));
    }

    @Test
    void dispatchRequiresBothConsentsAndSendsOnlyAGenericReminder() {
        UUID sender = account();
        UUID recipient = account();
        UUID outsider = account();
        UUID journey = UUID.randomUUID();
        UUID contact = UUID.randomUUID();
        try {
            jdbc.update("insert into monitored_journey(id,owner_id,name,status,route,created_at) values (?,?,?,'ACTIVE','{}',now())",
                journey, sender, "Private journey label");
            jdbc.update("""
                insert into family_contact(id,inviter_id,invitee_id,status,created_at,expires_at)
                values (?,?,?,'PENDING',now(),now()+interval '1 day')
                """,contact,sender,recipient);
            assertThatThrownBy(() -> family.grant(sender,contact,journey,60)).isInstanceOf(ResponseStatusException.class);
            contacts.decide(recipient,contact,FamilyService.Decision.ACCEPT);
            assertThatThrownBy(() -> family.prefer(outsider,contact,true,true)).isInstanceOf(ResponseStatusException.class);
            assertThatThrownBy(() -> family.grant(recipient,contact,journey,60)).isInstanceOf(ResponseStatusException.class);
            var permission = family.grant(sender,contact,journey,60);
            addNotice(journey,"before-opt-in");
            assertThat(family.overview(recipient).inbox()).isEmpty();

            family.prefer(recipient,contact,true,true);
            alerts.preferences(recipient,new NotificationPreference(true,true,Set.of(HazardType.EARTHQUAKE),SeverityLevel.UNKNOWN,true));
            var subscriptionId = UUID.randomUUID();
            jdbc.update("""
                insert into push_subscription(id,owner_id,endpoint_hash,endpoint,p256dh,auth_secret)
                values (?,?,?,'https://push.example.invalid/example','fixture-public','fixture-auth')
                """, subscriptionId,recipient,subscriptionId.toString());
            when(gateway.configured()).thenReturn(true);
            when(gateway.send(any(),anyString(),anyString(),anyInt())).thenReturn(PushGateway.Result.sent());
            var notice = addNotice(journey,"first-valid-match");
            notices.create(notice);
            assertThat(family.overview(sender).inbox()).isEmpty();
            assertThat(family.overview(outsider).inbox()).isEmpty();
            var items = family.overview(recipient).inbox();
            assertThat(items).hasSize(1);
            var item = items.getFirst();
            assertThat(item.source()).isEqualTo("USGS");
            assertThat(json.writeValueAsString(item)).doesNotContain("latitude","longitude","Private journey label",journey.toString());
            assertThatThrownBy(() -> family.acknowledge(sender,item.id())).isInstanceOf(ResponseStatusException.class);
            family.acknowledge(recipient,item.id());
            assertThat(family.overview(recipient).inbox().getFirst().acknowledgedAt()).isNotNull();
            assertThat(family.history(recipient,item.id()).getFirst().state()).isEqualTo("PENDING");

            worker.dispatch();
            var payload = ArgumentCaptor.forClass(String.class);
            verify(gateway).send(argThat((Subscription subscription) -> subscription.owner().equals(recipient)),
                payload.capture(),eq(item.id().toString().replace("-","")),intThat(ttl -> ttl > 0 && ttl <= 900));
            assertThat(payload.getValue()).contains("\"channel\":\"family\"","trusted contact update")
                .doesNotContain("USGS","earthquake","latitude","longitude","first-valid-match","Private journey label",
                    sender.toString(),journey.toString());
            assertThat(family.history(recipient,item.id()).getFirst().state()).isEqualTo("SENT");

            addNotice(journey,"cancel-before-send");
            family.stop(sender,permission.id());
            worker.dispatch();
            verify(gateway,times(1)).send(any(),anyString(),anyString(),anyInt());
            assertThat(family.overview(recipient).inbox()).isEmpty();
            var expiring = family.grant(sender,contact,journey,60);
            addNotice(journey,"expire-before-send");
            var expiredItem = family.overview(recipient).inbox().getFirst().id();
            jdbc.update("""
                update family_notice_grant set created_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute'
                where id=?
                """,expiring.id());
            assertThatThrownBy(() -> family.history(recipient,expiredItem)).isInstanceOf(ResponseStatusException.class);
            worker.dispatch();
            verify(gateway,times(1)).send(any(),anyString(),anyString(),anyInt());
            family.expire();
            assertThat(jdbc.queryForObject("select count(*) from family_notice_item where id=?",Integer.class,expiredItem)).isZero();

            family.grant(sender,contact,journey,60);
            addNotice(journey,"recipient-withdrew-consent");
            family.prefer(recipient,contact,false,false);
            family.prefer(recipient,contact,true,true);
            worker.dispatch();
            assertThat(family.overview(recipient).inbox()).isEmpty();
            verify(gateway,times(1)).send(any(),anyString(),anyString(),anyInt());

            addNotice(journey,"contact-revoked");
            contacts.decide(recipient,contact,FamilyService.Decision.REVOKE);
            worker.dispatch();
            verify(gateway,times(1)).send(any(),anyString(),anyString(),anyInt());
            assertThat(family.overview(recipient).inbox()).isEmpty();
            assertThat(family.overview(sender).grants()).isEmpty();
        } finally {
            jdbc.update("delete from monitored_journey where id=?",journey);
            jdbc.update("delete from user_account where id in (?,?,?)",sender,recipient,outsider);
        }
    }

    private UUID account() {
        var id = UUID.randomUUID();
        jdbc.update("insert into user_account(id,username,password_hash) values (?,?,'fixture-only')",
            id,"family_"+id.toString().replace("-",""));
        return id;
    }

    private JourneyNotice addNotice(UUID journey,String externalId) {
        var notice = new JourneyNotice(UUID.randomUUID(),journey,clock.instant(),"NEW_MATCHING_OBSERVATION",
            FeatureFixtures.assessment(false,externalId).matches().getFirst(),"Fixture match");
        notices.create(notice);
        return notice;
    }
}
