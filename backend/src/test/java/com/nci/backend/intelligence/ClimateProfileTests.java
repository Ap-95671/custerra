package com.nci.backend.intelligence;

import com.nci.backend.provider.ProviderException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ClimateProfileTests {
    private static final Instant NOW = Instant.parse("2026-11-27T12:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private final ObjectMapper json = new ObjectMapper();

    @Test void aggregatesCompleteUtcPeriodsAndLeapDays() {
        var profile = ClimateProfileController.parse(fixture(false, false), NOW);
        assertThat(profile.years()).hasSize(30);
        assertThat(profile.years().get(0).precipitationMm()).isEqualTo(365.0);
        assertThat(profile.years().get(1).precipitationMm()).isEqualTo(366.0);
        assertThat(profile.monthlyNormals().get(1).normalPrecipitationMm()).isCloseTo(28.0 + 8.0 / 30, within(1e-10));
        assertThat(profile.monthlyNormals().get(5).normalTemperatureC()).isCloseTo(12.9, within(1e-10));
        assertThat(profile.temperatureChangePerDecadeC()).isCloseTo(2.0, within(1e-10));
        assertThat(profile.temperatureFit().lower95()).isCloseTo(2.0, within(1e-10));
        assertThat(profile.temperatureFit().upper95()).isCloseTo(2.0, within(1e-10));
        assertThat(profile.monthlyNormals().get(1).precipitationStdDevMm()).isPositive();
        assertThat(profile.monthlyNormals().get(2).precipitationStdDevMm()).isZero();
        assertThat(profile.missingTemperatureDays()).isZero();
        assertThat(profile.source()).contains("ERA5");
    }

    @Test void withholdsAffectedValuesAndRejectsBadDates() {
        var profile = ClimateProfileController.parse(fixture(true, false), NOW);
        assertThat(profile.years().getFirst().meanTemperatureC()).isNull();
        assertThat(profile.years().getFirst().precipitationMm()).isEqualTo(364.0);
        assertThat(profile.monthlyNormals().getFirst().normalTemperatureC()).isNull();
        assertThat(profile.monthlyNormals().get(1).normalTemperatureC()).isNotNull();
        assertThat(profile.temperatureChangePerDecadeC()).isNull();
        assertThat(profile.missingTemperatureDays()).isEqualTo(1);
        assertThatThrownBy(() -> ClimateProfileController.parse(fixture(false, true), NOW)).isInstanceOf(ProviderException.class);
    }

    @Test void cachesRoundedCoordinateAndHonorsProviderAndInstallationLimits() {
        var rest = RestClient.builder();
        var upstream = MockRestServiceServer.bindTo(rest).build();
        upstream.expect(requestTo("https://archive-api.open-meteo.com/v1/archive?latitude=28.5&longitude=77.25"
                + "&start_date=1991-01-01&end_date=2020-12-31&daily=temperature_2m_mean,precipitation_sum"
                + "&models=era5&timezone=GMT&cell_selection=nearest&elevation=nan"))
                .andRespond(withSuccess(json.writeValueAsString(fixture(false, false)), MediaType.APPLICATION_JSON));
        var client = rest.build();
        var enabled = new ClimateProfileController(CLOCK, json, true, client);
        var first = enabled.profile(28.51, 77.26);
        assertThat(first.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(enabled.profile(28.49, 77.24).getBody()).isEqualTo(first.getBody());
        var disabled = new ClimateProfileController(CLOCK, json, false, client);
        assertThatThrownBy(() -> enabled.profile(Double.NaN, 0)).isInstanceOfSatisfying(ResponseStatusException.class,
                failure -> assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThatThrownBy(() -> enabled.profile(0, 0)).isInstanceOfSatisfying(ResponseStatusException.class,
                failure -> assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
        assertThatThrownBy(() -> disabled.profile(28.5, 77.25)).isInstanceOfSatisfying(ResponseStatusException.class,
                failure -> assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
        upstream.verify();
    }

    private tools.jackson.databind.JsonNode fixture(boolean missing, boolean badDate) {
        var root = json.createObjectNode().put("latitude", 28.5).put("longitude", 77.25).put("timezone", "GMT");
        root.putObject("daily_units").put("temperature_2m_mean", "°C").put("precipitation_sum", "mm");
        var daily = root.putObject("daily");
        var dates = daily.putArray("time");
        var temp = daily.putArray("temperature_2m_mean");
        var precip = daily.putArray("precipitation_sum");
        for (var date = ClimateProfileController.START; !date.isAfter(ClimateProfileController.END); date = date.plusDays(1)) {
            boolean first = date.equals(ClimateProfileController.START);
            dates.add(first && badDate ? date.plusDays(1).toString() : date.toString());
            if (first && missing) temp.addNull();
            else temp.add(10.0 + (date.getYear() - 1991) * 0.2);
            precip.add(first && missing ? 0 : 1);
        }
        return root;
    }
}
