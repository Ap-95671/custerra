package com.nci.backend.alert.dto;

import com.nci.backend.hazard.model.SeverityLevel;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

/** Optional browser delivery policy. Inbox eligibility is evaluated independently. */
public record PlacePushPreferences(
        @NotNull Boolean enabled,
        @Valid QuietHours quietHours,
        @NotNull Boolean allowCriticalDuringQuietHours) {

    public record QuietHours(
            @NotNull @Pattern(regexp = "(?:[01][0-9]|2[0-3]):[0-5][0-9]") String start,
            @NotNull @Pattern(regexp = "(?:[01][0-9]|2[0-3]):[0-5][0-9]") String end,
            @NotNull @Size(max = 80) String zoneId) {

        @AssertTrue
        @JsonIgnore
        public boolean isValidWindow() {
            return start != null && end != null && !start.equals(end)
                    && zoneId != null && ZoneId.getAvailableZoneIds().contains(zoneId);
        }

        private boolean contains(Instant instant) {
            var local = instant.atZone(ZoneId.of(zoneId)).toLocalTime();
            var startTime = LocalTime.parse(start);
            var endTime = LocalTime.parse(end);
            if (startTime.isBefore(endTime)) return !local.isBefore(startTime) && local.isBefore(endTime);
            return !local.isBefore(startTime) || local.isBefore(endTime);
        }
    }

    @AssertTrue
    @JsonIgnore
    public boolean isValidCriticalPolicy() {
        return !Boolean.TRUE.equals(allowCriticalDuringQuietHours) || (Boolean.TRUE.equals(enabled) && quietHours != null);
    }

    public boolean mutedAt(Instant instant, SeverityLevel severity) {
        return quietHours != null && quietHours.contains(instant)
                && !(Boolean.TRUE.equals(allowCriticalDuringQuietHours) && severity == SeverityLevel.CRITICAL);
    }
}
