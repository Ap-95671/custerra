package com.nci.backend.alert.service;
import java.time.*;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;
import com.nci.backend.alert.dto.AlertResponse;
import com.nci.backend.alert.repository.*;
import com.nci.backend.alert.provider.PushGateway;
@Service
public class NotificationDispatcher {
    private static final Duration PLACE_PUSH_MAX_AGE = Duration.ofMinutes(15);
    private final DeliveryRepository deliveries;private final AlertRepository alerts;private final PushSubscriptionRepository subscriptions;
    private final PushGateway push;private final TransactionTemplate tx;private final Clock clock;private final ObjectMapper json;
    public NotificationDispatcher(DeliveryRepository deliveries,AlertRepository alerts,PushSubscriptionRepository subscriptions,PushGateway push,TransactionTemplate tx,Clock clock,ObjectMapper json) {
        this.deliveries=deliveries;this.alerts=alerts;this.subscriptions=subscriptions;this.push=push;this.tx=tx;this.clock=clock;this.json=json;
    }
    public void dispatch() {
        tx.executeWithoutResult(status->deliveries.recover(clock.instant()));
        if(!push.configured()) return;
        for(int i=0;i<10;i++) {
            var next=tx.execute(status->deliveries.claim(clock.instant()));
            if(next==null || next.isEmpty()) return;
            var job=next.get();
            var place = job.notification().locationNotice();
            var outcome = place == null ? sendJourney(job) : sendPlace(job, place);
            tx.executeWithoutResult(status->{
                String state=outcome.outcome().equals("RETRY") ? (job.attempt()<3?"PENDING":"FAILED") : outcome.outcome().equals("EXPIRED")?"FAILED":outcome.outcome();
                deliveries.finish(job,state,outcome.error(),clock.instant());
                if(outcome.outcome().equals("EXPIRED")) subscriptions.expire(job.subscription().id());
            });
            if(Thread.currentThread().isInterrupted()) return;
        }
    }

    private PushGateway.Result sendJourney(DeliveryRepository.Job job) {
        var notice = job.notification().notice();
        var event = notice.evidence().event();
        var preference = alerts.preferences(job.subscription().owner());
        if (!alerts.active(notice.journeyId())) return new PushGateway.Result("CANCELLED","JOURNEY_NOT_ACTIVE");
        if (!preference.pushEnabled() || !preference.accepts(event.hazardType(),event.severity()))
            return new PushGateway.Result("CANCELLED","PREFERENCE_DISABLED");
        if (notice.createdAt().isBefore(clock.instant().minus(Duration.ofHours(24))))
            return new PushGateway.Result("CANCELLED","NOTICE_TOO_OLD");
        String text=event.hazardType()+" · "+event.informationType()+" · "+event.source()+" · "+notice.type()+" · "+notice.createdAt()+". Review current evidence; this is informational, not an official warning.";
        String payload=json.writeValueAsString(Map.of("id",job.notification().id().toString(),"title","Custerra · "+job.notification().journeyName(),"body",text,"url","/alerts?notice="+job.notification().id()));
        try { return push.send(job.subscription(),payload,job.notification().id().toString().replace("-","")); }
        catch(RuntimeException failure) { return new PushGateway.Result("UNCERTAIN","DELIVERY_OUTCOME_UNKNOWN"); }
    }

    private PushGateway.Result sendPlace(DeliveryRepository.Job job, AlertResponse.LocationNotice notice) {
        var owner = job.subscription().owner();
        var preference = alerts.preferences(owner);
        if (!preference.pushEnabled() || !preference.accepts(notice.hazardType(), notice.severity()))
            return new PushGateway.Result("CANCELLED", "PREFERENCE_DISABLED");
        var now = clock.instant();
        var freshnessDeadline = notice.createdAt().plus(PLACE_PUSH_MAX_AGE);
        var deadline = notice.expiresAt().isBefore(freshnessDeadline) ? notice.expiresAt() : freshnessDeadline;
        long ttl = Duration.between(now, deadline).toSeconds();
        if (ttl < 1) return new PushGateway.Result("CANCELLED", "WARNING_DELIVERY_EXPIRED");
        var cancellation = alerts.locationPushCancellation(owner, notice, now);
        if (cancellation != null) return new PushGateway.Result("CANCELLED", cancellation);
        var id = job.notification().id().toString();
        String payload = json.writeValueAsString(Map.of("id", id, "title", "Custerra alert",
                "body", "Review a matching official alert in your Custerra inbox.", "expiresAt", deadline.toString()));
        try { return push.send(job.subscription(), payload, id.replace("-", ""), (int) ttl); }
        catch(RuntimeException failure) { return new PushGateway.Result("UNCERTAIN","DELIVERY_OUTCOME_UNKNOWN"); }
    }
}
