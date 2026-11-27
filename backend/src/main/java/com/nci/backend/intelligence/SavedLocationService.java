package com.nci.backend.intelligence;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import com.nci.backend.alert.dto.AlertResponse.LocationNotice;
import com.nci.backend.alert.service.NotificationService;
import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.hazard.model.SeverityLevel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class SavedLocationService {
    private static final Set<String> OFFICIAL_SOURCES = Set.of("NWS", "SACHET");
    private static final Set<String> OFFICIAL_INFORMATION = Set.of("OFFICIAL_WARNING", "OFFICIAL_WATCH", "OFFICIAL_ADVISORY");
    public record Change(String source, String eventId, String type) {}
    public record Check(UUID id, UUID locationId, Instant checkedAt, IntelligenceService.Response evidence, List<Change> changes) {}
    public record Configuration(boolean schedulerEnabled, long intervalSeconds, List<String> channels) {}

    private final SavedLocationRepository repository;
    private final IntelligenceService intelligence;
    private final NotificationService notifications;
    private final TransactionTemplate transactions;
    private final Clock clock;
    private final boolean schedulerEnabled;
    private final Duration interval;

    public SavedLocationService(SavedLocationRepository repository, IntelligenceService intelligence,
            NotificationService notifications, TransactionTemplate transactions, Clock clock,
            @Value("${SAVED_LOCATION_MONITORING_ENABLED:false}") boolean schedulerEnabled,
            @Value("${SAVED_LOCATION_INTERVAL_MS:600000}") long intervalMs) {
        if (intervalMs < 60_000 || intervalMs > 86_400_000)
            throw new IllegalArgumentException("Saved place interval must be between one minute and one day");
        this.repository = repository;
        this.intelligence = intelligence;
        this.notifications = notifications;
        this.transactions = transactions;
        this.clock = clock;
        this.schedulerEnabled = schedulerEnabled;
        this.interval = Duration.ofMillis(intervalMs);
    }

    public Configuration configuration() {
        return new Configuration(schedulerEnabled, interval.toSeconds(), List.of("IN_APP_CHECK_HISTORY", "IN_APP_INBOX", "WEB_PUSH"));
    }

    public Check check(UUID owner, UUID id) {
        return check(owner, id, false);
    }

    private Check check(UUID owner, UUID id, boolean scheduled) {
        var startedAt = clock.instant();
        var location = repository.get(owner, id);
        if (scheduled && !location.monitoringOptIn()) return null;
        var response = intelligence.nearby(location.latitude(), location.longitude(), location.radiusKm(), location.days());
        return transactions.execute(status -> {
            var check = repository.record(owner, location, response, startedAt, clock.instant(), scheduled);
            var preferences = repository.get(owner, id);
            if (preferences.notificationsOptIn() && !check.changes().isEmpty()) {
                notifications.locationNoticesCreated(owner, notices(preferences, check),
                        preferences.monitoringOptIn(), preferences.pushPreferences());
            }
            return check;
        });
    }

    private List<LocationNotice> notices(SavedLocationRepository.Location location, Check check) {
        var changesBySource = check.changes().stream()
                .filter(change -> OFFICIAL_SOURCES.contains(change.source()))
                .collect(Collectors.groupingBy(Change::source,
                        Collectors.toMap(Change::eventId, Change::type, (first, second) -> second)));
        return check.evidence().items().stream()
                .filter(item -> item.spatial() != null && item.spatial().distanceKm() != null
                        && item.spatial().distanceKm() <= location.radiusKm())
                .map(IntelligenceService.Item::event)
                .map(event -> {
                    var sourceChanges = changesBySource.get(event.source());
                    if (sourceChanges == null || !OFFICIAL_INFORMATION.contains(event.informationType())) return null;
                    var change = sourceChanges.get(event.id());
                    if (change == null) return null;
                    var at = check.checkedAt();
                    if (!"CURRENT".equals(event.stateAt(at)) || event.expiresAt() == null
                            || event.issuedAt().isAfter(at) || event.retrievedAt().isAfter(at)
                            || event.retrievedAt().isBefore(at.minusSeconds(120))) return null;
                    var hazard = HazardType.valueOf(event.hazardType());
                    var severity = normalizeSeverity(event.severity());
                    if (!location.hazardTypes().isEmpty() && !location.hazardTypes().contains(hazard)) return null;
                    if (severity.ordinal() < location.minimumSeverity().ordinal()) return null;
                    return new LocationNotice(location.id(), location.name(), at, change,
                            hazard, severity, event.severity(), event.source(), event.title(), event.sourceUrl(),
                            event.issuedAt(), event.expiresAt(), event.id(), location.watchAreaVersion());
                }).filter(Objects::nonNull).toList();
    }

    private static SeverityLevel normalizeSeverity(String source) {
        return switch (source) {
            case "Extreme" -> SeverityLevel.CRITICAL;
            case "Severe" -> SeverityLevel.HIGH;
            case "Moderate" -> SeverityLevel.MODERATE;
            case "Minor" -> SeverityLevel.LOW;
            default -> SeverityLevel.UNKNOWN;
        };
    }

    @Scheduled(fixedDelayString = "${SAVED_LOCATION_INTERVAL_MS:600000}")
    public void monitor() {
        if (!schedulerEnabled) return;
        for (var due : repository.due(clock.instant().minus(interval))) {
            try { check(due.owner(), due.id(), true); }
            catch (RuntimeException ignored) {
                // Preserve the last successful baseline and allow the next bounded cycle to retry.
            }
        }
    }
}
