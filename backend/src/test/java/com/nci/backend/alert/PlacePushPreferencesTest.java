package com.nci.backend.alert;

import com.nci.backend.alert.dto.PlacePushPreferences;
import com.nci.backend.alert.dto.PlacePushPreferences.QuietHours;
import com.nci.backend.hazard.model.SeverityLevel;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class PlacePushPreferencesTest {
    @Test void overnightWindowUsesInclusiveStartAndExclusiveEndInConfiguredZone() {
        var preferences = new PlacePushPreferences(true, new QuietHours("22:00", "07:00", "Asia/Kolkata"), false);
        assertThat(preferences.mutedAt(Instant.parse("2026-11-25T16:29:59Z"), SeverityLevel.HIGH)).isFalse();
        assertThat(preferences.mutedAt(Instant.parse("2026-11-25T16:30:00Z"), SeverityLevel.HIGH)).isTrue();
        assertThat(preferences.mutedAt(Instant.parse("2026-11-26T01:29:59Z"), SeverityLevel.CRITICAL)).isTrue();
        assertThat(preferences.mutedAt(Instant.parse("2026-11-26T01:30:00Z"), SeverityLevel.HIGH)).isFalse();
    }

    @Test void criticalOptionOnlyBypassesScheduleIncludingRepeatedLocalHour() {
        var preferences = new PlacePushPreferences(true, new QuietHours("01:00", "02:00", "America/New_York"), true);
        for (var instant : new String[]{"2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z"}) {
            assertThat(preferences.mutedAt(Instant.parse(instant), SeverityLevel.HIGH)).isTrue();
            assertThat(preferences.mutedAt(Instant.parse(instant), SeverityLevel.CRITICAL)).isFalse();
        }
    }
}
