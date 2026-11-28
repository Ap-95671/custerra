package com.nci.backend.intelligence;

import com.nci.backend.provider.ProviderException;
import com.nci.backend.provider.ProviderHttp;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/v1/intelligence/climate")
public class ClimateProfileController {
    static final LocalDate START = LocalDate.of(1991, 1, 1);
    static final LocalDate END = LocalDate.of(2020, 12, 31);
    private static final int YEARS = END.getYear() - START.getYear() + 1;
    private static final int MONTHS = 12;
    private static final int DAYS = (int) ChronoUnit.DAYS.between(START, END) + 1;
    private static final String TEMPERATURE = "temperature_2m_mean";
    private static final String DAILY_MAX = "temperature_2m_max";
    private static final String PRECIPITATION = "precipitation_sum";
    private static final String SOURCE = "Open-Meteo / ECMWF ERA5 reanalysis";
    private static final String SOURCE_URL = "https://open-meteo.com/en/docs/historical-weather-api";

    public record Year(int year, Double meanTemperatureC, Double precipitationMm) {}
    public record Month(int month, Double normalTemperatureC, Double normalPrecipitationMm, Double precipitationStdDevMm) {}
    public record YearIndicators(int year,Integer daysAtLeast35C,Integer monthsBelowLocalRainfallP20,
                                 Double meanTemperatureAnomalyC,Double precipitationAnomalyMm) {}
    public record Trend(double changePerDecade, double lower95, double upper95, int lagYears) {}
    public record Profile(LocalDate referenceStart, LocalDate referenceEnd, List<Year> years, List<Month> monthlyNormals,
                          Double temperatureChangePerDecadeC, Double precipitationChangePerDecadeMm,
                          int missingTemperatureDays, int missingPrecipitationDays, double gridLatitude, double gridLongitude,
                          double resolutionDegrees, Instant retrievedAt, String source, String sourceUrl,
                          Trend temperatureFit, Trend precipitationFit,List<YearIndicators> historicalIndicators) {}
    private record Grid(double latitude, double longitude) {}

    private final boolean enabled;
    private final Clock clock;
    private final ObjectMapper json;
    private final RestClient client;
    private final LinkedHashMap<Grid, Profile> cache = new LinkedHashMap<>(16, 0.75f, true);
    private Instant nextRequest = Instant.MIN;
    private LocalDate budgetDay;
    private int requestsToday;
    private boolean inFlight;

    @Autowired
    public ClimateProfileController(Clock clock, ObjectMapper json,
            @Value("${CUSTERRA_CLIMATE_ARCHIVE_ENABLED:false}") boolean enabled) {
        this(clock, json, enabled, ProviderHttp.client(3000, 20000));
    }

    ClimateProfileController(Clock clock, ObjectMapper json, boolean enabled, RestClient client) {
        this.enabled = enabled;
        this.clock = clock;
        this.json = json;
        this.client = client;
    }

    @GetMapping
    public ResponseEntity<Profile> profile(@RequestParam @DecimalMin("-90") @DecimalMax("90") double latitude,
                                           @RequestParam @DecimalMin("-180") @DecimalMax("180") double longitude) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (!enabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        var grid = new Grid(Math.round(latitude * 4) / 4.0, Math.round(longitude * 4) / 4.0);
        var now = clock.instant();
        synchronized (cache) {
            var previous = cache.get(grid);
            if (previous != null && previous.retrievedAt().plus(30, ChronoUnit.DAYS).isAfter(now)) return response(previous);
            var today = LocalDate.ofInstant(now, ZoneOffset.UTC);
            if (!today.equals(budgetDay)) {
                budgetDay = today;
                requestsToday = 0;
            }
            // Long archive requests are weighted by the shared provider. Keep a small local allowance.
            if (inFlight || now.isBefore(nextRequest) || requestsToday >= 10)
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
            requestsToday++;
            nextRequest = now.plusSeconds(120);
            inFlight = true;
        }
        try {
            var uri = URI.create("https://archive-api.open-meteo.com/v1/archive?latitude=" + grid.latitude()
                    + "&longitude=" + grid.longitude() + "&start_date=" + START + "&end_date=" + END
                    + "&daily=" + TEMPERATURE + "," + PRECIPITATION + "," + DAILY_MAX
                    + "&models=era5&timezone=GMT&cell_selection=nearest&elevation=nan");
            var bytes = ProviderHttp.get(client, uri, "application/json", 512 * 1024);
            var profile = parse(json.readTree(bytes), clock.instant());
            synchronized (cache) {
                cache.put(grid, profile);
                if (cache.size() > 200) cache.pollFirstEntry();
            }
            return response(profile);
        } catch (JacksonException malformed) {
            throw new ProviderException(false);
        } finally {
            synchronized (cache) { inFlight = false; }
        }
    }

    private static ResponseEntity<Profile> response(Profile profile) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(profile);
    }

    static Profile parse(JsonNode root, Instant retrievedAt) {
        if (root == null || !root.isObject()) throw new ProviderException(false);
        var units = root.path("daily_units");
        var daily = root.path("daily");
        var dates = daily.path("time");
        var temperature = daily.path(TEMPERATURE);
        var precipitation = daily.path(PRECIPITATION);
        var dailyMax = daily.path(DAILY_MAX);
        boolean hasDailyMax = completeArray(dailyMax) && "°C".equals(units.path(DAILY_MAX).asText());
        var hot = new Integer[YEARS];
        var monthlyPrecipitation = new Double[YEARS][MONTHS];
        double latitude = number(root.path("latitude"));
        double longitude = number(root.path("longitude"));
        if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || !"GMT".equals(root.path("timezone").asText())
                || !"°C".equals(units.path(TEMPERATURE).asText()) || !"mm".equals(units.path(PRECIPITATION).asText())
                || !completeArray(dates) || !completeArray(temperature) || !completeArray(precipitation))
            throw new ProviderException(false);

        var years = new ArrayList<Year>(YEARS);
        var normals = new Aggregate[MONTHS];
        for (int month = 0; month < MONTHS; month++) normals[month] = new Aggregate();
        int missingTemperature = 0;
        int missingPrecipitation = 0;
        int row = 0;
        for (int year = START.getYear(); year <= END.getYear(); year++) {
            var annual = new Aggregate();
            int hotDays=0;
            boolean completeMaximum=hasDailyMax;
            int yearIndex=year-START.getYear();
            for (int month = 1; month <= MONTHS; month++) {
                var monthStart = LocalDate.of(year, month, 1);
                var days = new Aggregate();
                for (int day = 0; day < monthStart.lengthOfMonth(); day++, row++) {
                    if (!monthStart.plusDays(day).toString().equals(dates.get(row).asText())) throw new ProviderException(false);
                    var temp = temperature.get(row).isNull() ? null : number(temperature.get(row));
                    var rain = precipitation.get(row).isNull() ? null : number(precipitation.get(row));
                    if (rain != null && rain < 0) throw new ProviderException(false);
                    if (hasDailyMax && !dailyMax.get(row).isNull()) {
                        if (number(dailyMax.get(row))>=35) hotDays++;
                    } else completeMaximum=false;
                    annual.add(temp, rain);
                    days.add(temp, rain);
                }
                monthlyPrecipitation[yearIndex][month-1]=days.totalPrecipitation();
                normals[month - 1].add(days.meanTemperature(), days.totalPrecipitation());
            }
            hot[yearIndex]=completeMaximum ? hotDays : null;
            missingTemperature += annual.missingTemperature;
            missingPrecipitation += annual.missingPrecipitation;
            years.add(new Year(year, annual.meanTemperature(), annual.totalPrecipitation()));
        }
        var monthly = new ArrayList<Month>(MONTHS);
        for (int month = 0; month < MONTHS; month++) {
            var normal = normals[month];
            var precipitationTotal = normal.totalPrecipitation();
            monthly.add(new Month(month + 1, normal.meanTemperature(), precipitationTotal == null ? null : precipitationTotal / YEARS, normal.precipitationStdDev()));
        }
        var temperatureFit = slope(years, Year::meanTemperatureC);
        var precipitationFit = slope(years, Year::precipitationMm);
        return new Profile(START, END, List.copyOf(years), List.copyOf(monthly),
                temperatureFit == null ? null : temperatureFit.changePerDecade(),
                precipitationFit == null ? null : precipitationFit.changePerDecade(),
                missingTemperature, missingPrecipitation, latitude, longitude, 0.25, retrievedAt, SOURCE, SOURCE_URL,
                temperatureFit, precipitationFit,indicators(years,hot,monthlyPrecipitation));
    }

    private static List<YearIndicators> indicators(List<Year> years,Integer[] hot,Double[][] monthly) {
        var cutoffs = new Double[MONTHS];
        for (int m=0; m<MONTHS; m++) {
            final int month=m;
            var ordered=java.util.Arrays.stream(monthly).map(row -> row[month]).filter(java.util.Objects::nonNull).sorted().toList();
            if (ordered.size()==YEARS) {
                double rank=(YEARS-1)*0.20;
                int lower=(int)Math.floor(rank);
                cutoffs[month]=ordered.get(lower)+(rank-lower)*(ordered.get(lower+1)-ordered.get(lower));
            }
        }
        Double temperatureMean = referenceMean(years,Year::meanTemperatureC);
        Double precipitationMean = referenceMean(years,Year::precipitationMm);
        var output = new ArrayList<YearIndicators>();
        for (int index=0; index<YEARS; index++) {
            var year=years.get(index);
            int dry=0;
            boolean complete=true;
            for (int month=0; month<MONTHS; month++) {
                if (monthly[index][month]==null || cutoffs[month]==null) complete=false;
                else if (monthly[index][month]<cutoffs[month]) dry++;
            }
            output.add(new YearIndicators(year.year(),hot[index],complete ? dry : null,
                    temperatureMean==null ? null : year.meanTemperatureC()-temperatureMean,
                    precipitationMean==null ? null : year.precipitationMm()-precipitationMean));
        }
        return List.copyOf(output);
    }

    private static Double referenceMean(List<Year> years,Function<Year,Double> value) {
        var valid=years.stream().map(value).filter(java.util.Objects::nonNull).toList();
        return valid.size()==YEARS ? valid.stream().mapToDouble(Double::doubleValue).average().orElseThrow() : null;
    }

    private static boolean completeArray(JsonNode node) {
        return node.isArray() && node.size() == DAYS;
    }

    private static double number(JsonNode node) {
        if (!node.isNumber() || !Double.isFinite(node.asDouble())) throw new ProviderException(false);
        return node.asDouble();
    }

    private static Trend slope(List<Year> years, Function<Year, Double> value) {
        double midpoint = (START.getYear() + END.getYear()) / 2.0;
        double numerator = 0;
        double denominator = 0;
        double mean = 0;
        for (var year : years) {
            var reading = value.apply(year);
            if (reading == null) return null;
            double centered = year.year() - midpoint;
            numerator += centered * reading;
            denominator += centered * centered;
            mean += reading / years.size();
        }
        double slope = numerator / denominator;
        double[] scores = new double[years.size()];
        double covariance = 0;
        for (int index = 0; index < years.size(); index++) {
            var year = years.get(index);
            double centered = year.year() - midpoint;
            scores[index] = centered * (value.apply(year) - (mean + slope * centered));
            covariance += scores[index] * scores[index];
        }
        int lags = 3;
        // Newey-West covariance with Bartlett weights over a fixed three-year lag.
        for (int lag = 1; lag <= lags; lag++) {
            double weight = 2.0 * (1.0 - lag / (lags + 1.0));
            for (int index = lag; index < scores.length; index++) covariance += weight * scores[index] * scores[index - lag];
        }
        double change = 10 * slope;
        double margin = 1.96 * 10 * Math.sqrt(Math.max(0, covariance)) / denominator;
        if (!Double.isFinite(change) || !Double.isFinite(margin)) throw new ProviderException(false);
        return new Trend(change,change-margin,change+margin,lags);
    }

    private static class Aggregate {
        private int count;
        private int missingTemperature;
        private int missingPrecipitation;
        private double temperature;
        private double precipitation;
        private double precipitationSquares;

        void add(Double temp, Double rain) {
            count++;
            if (temp == null) missingTemperature++;
            else temperature += temp;
            if (rain == null) missingPrecipitation++;
            else { precipitation += rain; precipitationSquares += rain*rain; }
            if (!Double.isFinite(temperature) || !Double.isFinite(precipitation) || !Double.isFinite(precipitationSquares)) throw new ProviderException(false);
        }

        Double meanTemperature() { return missingTemperature == 0 ? temperature / count : null; }
        Double totalPrecipitation() { return missingPrecipitation == 0 ? precipitation : null; }
        Double precipitationStdDev() {
            if (missingPrecipitation > 0 || count < 2) return null;
            return Math.sqrt(Math.max(0, (precipitationSquares-precipitation*precipitation/count)/(count-1)));
        }
    }
}
