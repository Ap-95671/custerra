package com.nci.backend.intelligence;

import java.net.URI;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;

import com.nci.backend.provider.ProviderException;
import com.nci.backend.provider.ProviderHttp;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class HistoricalEvidence {
    private static final Instant FIRST_REQUEST = Instant.MIN;
    private static final String EONET_EVENTS = "https://eonet.gsfc.nasa.gov/api/v3/events";
    private static final String NWS_ALERTS = "https://api.weather.gov/alerts";
    private final ObjectMapper json;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final IntelligenceFeed parser;
    private final RestClient http;
    private final boolean nwsEnabled;
    private final boolean eonetEnabled;
    private Instant nextFetch = FIRST_REQUEST;

    public record Source(String name, String coverage, Instant retrievedAt, String detail) {}
    public record Window(LocalDate from, LocalDate through, Instant retrievedAt, List<Source> sources,
            List<IntelligenceEvent> records) {}

    @Autowired
    public HistoricalEvidence(ObjectMapper json, JdbcTemplate jdbc, Clock clock, IntelligenceFeed parser,
            @Value("${NWS_ENABLED:true}") boolean nwsEnabled, @Value("${EONET_ENABLED:true}") boolean eonetEnabled) {
        this(json, jdbc, clock, parser, ProviderHttp.client(2000, 5000), nwsEnabled, eonetEnabled);
    }

    HistoricalEvidence(ObjectMapper json, JdbcTemplate jdbc, Clock clock, IntelligenceFeed parser,
            RestClient http, boolean nwsEnabled, boolean eonetEnabled) {
        this.json=json; this.jdbc=jdbc; this.clock=clock; this.parser=parser; this.http=http;
        this.nwsEnabled=nwsEnabled; this.eonetEnabled=eonetEnabled;
    }

    public synchronized Window query(LocalDate from, LocalDate through) {
        var now = clock.instant();
        var today = now.atZone(ZoneOffset.UTC).toLocalDate();
        if (from.isBefore(LocalDate.of(2000, 1, 1)) || through.isBefore(from) || through.isAfter(today)
                || ChronoUnit.DAYS.between(from, through) >= 90)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at most 90 UTC days from 2000 to today.");
        var cached = jdbc.query("""
                SELECT payload::text FROM historical_evidence_window
                WHERE start_day = ? AND end_day = ? AND retrieved_at > ?
                """, (rs,n) -> json.readValue(rs.getString(1),Window.class),
                from, through, Timestamp.from(now.minusSeconds(900)));
        if (!cached.isEmpty()) {
            var prior = cached.getFirst();
            var records = prior.records().stream().filter(event -> event.source().equals("NWS") ? nwsEnabled : eonetEnabled).toList();
            var sources = prior.sources().stream().map(source -> (source.name().equals("NWS") ? nwsEnabled : eonetEnabled)
                    ? source : new Source(source.name(), "UNAVAILABLE", null, "Source disabled in this installation.")).toList();
            return new Window(from, through, prior.retrievedAt(), sources, records);
        }
        if (now.isBefore(nextFetch)) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        nextFetch = now.plusSeconds(5);
        var records = new java.util.ArrayList<IntelligenceEvent>();
        var sources = new java.util.ArrayList<Source>();
        var start = from.atStartOfDay().toInstant(ZoneOffset.UTC);
        var end = through.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        var eonet = !eonetEnabled ? new Source("EONET", "UNAVAILABLE", null, "Source disabled in this installation.")
                : collect("EONET", EONET_EVENTS + "?status=all&limit=200&start=" + from + "&end=" + through,
                          start, end, records);
        sources.add(eonet);
        var nwsBeginning = now.minus(7, ChronoUnit.DAYS);
        if (!nwsEnabled) sources.add(new Source("NWS", "UNAVAILABLE", null, "Source disabled in this installation."));
        else if (!end.isAfter(nwsBeginning))
            sources.add(new Source("NWS", "OUTSIDE_WINDOW", null, "NWS retains roughly the past seven days in this service."));
        else {
            // NWS bounds the history API to seven days. Leave one minute for provider clock differences.
            var nwsStart = start.isAfter(nwsBeginning) ? start : nwsBeginning.plusSeconds(60);
            var nwsEnd = end.isBefore(now) ? end : now;
            if (nwsStart.isBefore(nwsEnd)) sources.add(collect("NWS", NWS_ALERTS + "?status=actual&limit=200&start="
                    + nwsStart + "&end=" + nwsEnd, nwsStart, nwsEnd, records));
            else sources.add(new Source("NWS", "OUTSIDE_WINDOW", null, "Requested dates fall outside the usable NWS window."));
        }
        var checked = clock.instant();
        var result = new Window(from, through, checked, List.copyOf(sources), records.stream()
                .sorted(Comparator.comparing(IntelligenceEvent::updatedAt).thenComparing(IntelligenceEvent::source).thenComparing(IntelligenceEvent::id))
                .toList());
        if (sources.stream().anyMatch(source -> source.retrievedAt() != null)) {
            // Public-source query cache only. Cap stored windows and keep provider-failure state visible.
            jdbc.update("""
                    INSERT INTO historical_evidence_window(start_day,end_day,retrieved_at,payload) VALUES (?,?,?,?::jsonb)
                    ON CONFLICT(start_day,end_day) DO UPDATE SET retrieved_at=EXCLUDED.retrieved_at,payload=EXCLUDED.payload
                    WHERE historical_evidence_window.retrieved_at < EXCLUDED.retrieved_at
                    """, from, through, Timestamp.from(checked), json.writeValueAsString(result));
            jdbc.update("""
                    DELETE FROM historical_evidence_window
                    WHERE (start_day,end_day) IN (SELECT start_day,end_day FROM historical_evidence_window
                    ORDER BY retrieved_at DESC,start_day DESC,end_day DESC OFFSET 100)
                    """);
        }
        return result;
    }

    private Source collect(String source, String url, Instant start, Instant end, List<IntelligenceEvent> records) {
        try {
            var root = json.readTree(ProviderHttp.get(http, URI.create(url), "application/geo+json, application/json", 6_000_000));
            if (root == null || !root.isObject()) throw new ProviderException(false);
            var at = clock.instant();
            var snapshot = source.equals("NWS") ? parser.parseNws(root,at) : parser.parseEonet(root,at,start,end);
            records.addAll(snapshot.items().stream().filter(event -> !event.updatedAt().isBefore(start)
                    && event.updatedAt().isBefore(end)).limit(200).toList());
            return new Source(source, "PARTIAL", at, source.equals("NWS")
                    ? "Up to 200 retained notices from the past seven days. Active status cannot be inferred from archived notices."
                    : "Up to 200 curated NASA events. Recorded positions and dates are approximate and coverage varies.");
        } catch (ProviderException | tools.jackson.core.JacksonException unavailable) {
            return new Source(source, "UNAVAILABLE", null, "Source could not be retrieved.");
        }
    }
}
