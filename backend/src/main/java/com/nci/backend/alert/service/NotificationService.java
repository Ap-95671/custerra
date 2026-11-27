package com.nci.backend.alert.service;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import com.nci.backend.alert.dto.AlertResponse;
import com.nci.backend.alert.dto.PlacePushPreferences;
import com.nci.backend.alert.repository.AlertRepository;
import com.nci.backend.monitoring.dto.JourneyNotice;
/** Eligibility and queue creation participate in the monitoring transaction; no network I/O here. */
@Service
public class NotificationService {
    private final AlertRepository repository;
    public NotificationService(AlertRepository repository) { this.repository=repository; }
    public void noticeCreated(JourneyNotice notice) {
        repository.owner(notice.journeyId()).ifPresent(journey->{
            var preference=repository.preferences(journey.owner());var event=notice.evidence().event();
            if(preference.accepts(event.hazardType(),event.severity())) repository.record(journey.owner(),journey.name(),notice,preference.pushEnabled());
        });
    }

    public void locationNoticesCreated(UUID owner, List<AlertResponse.LocationNotice> notices,
            boolean monitoringEnabled, PlacePushPreferences push) {
        if (notices.isEmpty()) return;
        var preferences = repository.preferences(owner);
        notices.stream().filter(notice -> preferences.accepts(notice.hazardType(), notice.severity()))
                .forEach(notice -> repository.recordLocation(owner, notice,
                        monitoringEnabled && preferences.pushEnabled() && Boolean.TRUE.equals(push.enabled())
                        && !push.mutedAt(notice.createdAt(), notice.severity())));
    }
}
