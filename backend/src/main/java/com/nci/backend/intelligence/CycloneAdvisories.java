package com.nci.backend.intelligence;

import com.nci.backend.operations.ProviderTelemetry;
import com.nci.backend.provider.ProviderHttp;
import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class CycloneAdvisories {
    private static final String PUBLISHER = "NOAA National Hurricane Center";
    private static final URI FEED = URI.create("https://www.nhc.noaa.gov/CurrentStorms.json");
    private static final String ROOT = "cyclones/";
    private static final Duration FRESHNESS = Duration.ofHours(12);
    private static final int PRODUCT_LIMIT = 300_000;
    private static final Map<String,String> BASINS = Map.of("al","Atlantic","ep","Eastern Pacific","cp","Central Pacific");

    public record Product(String kind,String revision,Instant issuedAt,String sourceUrl) {}
    public record Storm(String id,String name,String basin,String classification,Instant updatedAt,String freshness,
                        NhcGeometry.Position reportedCenter,List<Product> products) {}
    public record Snapshot(String publisher,String sourceUrl,String status,Instant retrievedAt,List<Storm> storms) {}
    public record ArchiveAdvisory(String stormId,String name,String revision,Instant issuedAt,String advisoryUrl) {}
    public record AdvisoryGeometry(String publisher,ArchiveAdvisory advisory,String status,
                                   NhcGeometry.Position observed,List<NhcGeometry.Position> forecast,
                                   IntelligenceEvent.Shape cone,String trackSourceUrl,String coneSourceUrl) {}
    private record Archive(ArchiveAdvisory advisory,AdvisoryGeometry geometry) {}
    record StormSource(Storm storm,Product track,Product cone) {}
    private record Cache(Instant nextCheck,Instant retrievedAt,boolean failed,List<StormSource> storms) {}

    private final Clock clock;
    private final ObjectMapper json;
    private final SpatialGeometry spatial;
    private final ProviderTelemetry telemetry;
    private final boolean enabled;
    private final List<Archive> archives;
    private final org.springframework.web.client.RestClient http = ProviderHttp.client(2500,4500);
    private volatile Cache cached = new Cache(Instant.EPOCH,null,false,List.of());

    public CycloneAdvisories(Clock clock,ObjectMapper json,SpatialGeometry spatial,ProviderTelemetry telemetry,
                           @Value("${custerra.nhc.enabled:true}") boolean enabled) throws IOException, NoSuchAlgorithmException {
        this.clock = clock;
        this.json = json;
        this.spatial = spatial;
        this.telemetry = telemetry;
        this.enabled = enabled;
        var saved = new ArrayList<Archive>();
        for (var entry : json.readTree(resource("archive.json",32_000))) {
            var row = new ArchiveAdvisory(entry.path("stormId").asString(),entry.path("name").asString(),
                    entry.path("revision").asString(),Instant.parse(entry.path("issuedAt").asString()),
                    sourceUrl(entry.path("advisoryUrl").asString(),"/archive/"));
            byte[] track = archiveProduct(entry.path("track"));
            byte[] cone = archiveProduct(entry.path("cone"));
            saved.add(new Archive(row,geometry(row,track,cone,entry.path("track").path("url").asString(),
                    entry.path("cone").path("url").asString(),"HISTORICAL_ADVISORY")));
        }
        archives = List.copyOf(saved);
    }

    Snapshot active() {
        if (!enabled) return new Snapshot(PUBLISHER,FEED.toString(),"DISABLED",null,List.of());
        var data = source();
        if (data.failed()) {
            return new Snapshot(PUBLISHER,FEED.toString(),"UNAVAILABLE",data.retrievedAt(),List.of());
        }
        return new Snapshot(PUBLISHER,FEED.toString(),data.storms().isEmpty() ? "NO_ACTIVE_STORMS_LISTED" : "SOURCE_SNAPSHOT",
                data.retrievedAt(),data.storms().stream().map(StormSource::storm).toList());
    }

    private Cache source() {
        var current = cached;
        return current.nextCheck().isAfter(clock.instant()) ? current : refresh();
    }

    private synchronized Cache refresh() {
        Instant now = clock.instant();
        if (cached.nextCheck().isAfter(now)) return cached;
        long started = System.nanoTime();
        String health = "UNAVAILABLE";
        try {
            var bytes = ProviderHttp.get(http,FEED,"application/json",262_144);
            var storms = parse(json.readTree(bytes),now);
            cached = new Cache(now.plusSeconds(180),now,false,storms);
            health = "HEALTHY";
        } catch (RuntimeException failure) {
            cached = new Cache(now.plusSeconds(30),cached.retrievedAt(),true,List.of());
        } finally {
            telemetry.record("NHC",health,System.nanoTime()-started);
        }
        return cached;
    }

    List<StormSource> parse(JsonNode raw,Instant now) {
        var catalogue = raw.path("activeStorms");
        if (!catalogue.isArray() || catalogue.size()>20) throw new IllegalArgumentException("Unexpected NHC catalogue");
        var output = new ArrayList<StormSource>();
        var seen = new HashSet<String>();
        for (var item : catalogue) {
            var id = item.path("id").asString().toLowerCase(Locale.ROOT);
            if (!id.matches("(?:al|ep|cp)[0-9]{6}") || !seen.add(id)) throw new IllegalArgumentException("Invalid NHC storm identifier");
            var updated = Instant.parse(item.path("lastUpdate").asString());
            if (updated.isAfter(now.plusSeconds(600))) throw new IllegalArgumentException("Future NHC storm update");
            var name = item.path("name").asString();
            var classification = item.path("classification").asString();
            if (name.isBlank() || name.length()>80 || classification.length()>16) throw new IllegalArgumentException("Invalid NHC storm metadata");
            var products = new ArrayList<Product>();
            for (var key : List.of("publicAdvisory","forecastAdvisory","forecastDiscussion")) {
                var product = product(item.path(key),key,now,false);
                if (product!=null) products.add(product);
            }
            var track = product(item.path("forecastTrack"),"forecastTrack",now,true);
            var cone = product(item.path("trackCone"),"trackCone",now,true);
            if (track!=null) products.add(track);
            if (cone!=null) products.add(cone);
            var latitude = item.has("latitudeNumeric") ? item.path("latitudeNumeric") : item.path("latitude_numeric");
            var longitude = item.has("longitudeNumeric") ? item.path("longitudeNumeric") : item.path("longitude_numeric");
            NhcGeometry.Position center = null;
            if (latitude.isNumber() && longitude.isNumber() && Math.abs(latitude.asDouble())<=90 && Math.abs(longitude.asDouble())<=180) {
                center = new NhcGeometry.Position(updated,longitude.asDouble(),latitude.asDouble());
            }
            var fresh = updated.plus(FRESHNESS).isAfter(now) ? "RECENT" : "STALE";
            output.add(new StormSource(new Storm(id,name,BASINS.get(id.substring(0,2)),classification,updated,fresh,center,List.copyOf(products)),track,cone));
        }
        return List.copyOf(output);
    }

    private Product product(JsonNode source,String kind,Instant now,boolean gis) {
        if (source.isMissingNode() || source.isNull()) return null;
        String revision = source.path("advNum").asString();
        var issued = Instant.parse(source.path("issuance").asString());
        if (!revision.matches("[0-9]{3}[A-Z]?") || issued.isAfter(now.plusSeconds(600))) throw new IllegalArgumentException("Invalid NHC advisory revision");
        String url = gis ? sourceUrl(source.path("kmzFile").asString(),"/storm_graphics/api/")
                : sourceUrl(source.path("url").asString(),"/text/","/archive/");
        return new Product(kind,revision,issued,url);
    }

    private static String sourceUrl(String text,String... prefixes) {
        var url = URI.create(text);
        var host = url.getHost();
        var path = url.getRawPath();
        if (!"https".equals(url.getScheme()) || host==null || !java.util.Set.of("www.nhc.noaa.gov","nhc.noaa.gov","www.hurricanes.gov","hurricanes.gov").contains(host)
                || url.getPort()!=-1 || url.getUserInfo()!=null || url.getRawQuery()!=null || url.getFragment()!=null
                || path==null || !path.matches("/[A-Za-z0-9_/.-]+") || !url.normalize().equals(url)
                || java.util.Arrays.stream(prefixes).noneMatch(path::startsWith)) {
            throw new IllegalArgumentException("Unexpected NOAA source URL");
        }
        return text;
    }

    List<ArchiveAdvisory> archive() {
        return archives.stream().map(Archive::advisory).toList();
    }

    AdvisoryGeometry archived(String storm,String revision) {
        return archives.stream().filter(item -> item.advisory().stormId().equals(storm) && item.advisory().revision().equals(revision))
                .map(Archive::geometry).findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    AdvisoryGeometry currentGeometry(String id,String revision) {
        if (!enabled) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var catalog = source();
        if (catalog.failed()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        var source = catalog.storms().stream().filter(item -> item.storm().id().equals(id)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var track = source.track();
        if (track==null || !track.revision().equals(revision))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (!track.issuedAt().plus(FRESHNESS).isAfter(clock.instant()))
            throw new ResponseStatusException(HttpStatus.GONE);
        var cone = source.cone();
        String coneUrl = cone!=null && revision.equals(cone.revision()) && track.issuedAt().equals(cone.issuedAt()) ? cone.sourceUrl() : null;
        String official = source.storm().products().stream().filter(p -> p.kind().equals("forecastAdvisory") && p.revision().equals(revision))
                .map(Product::sourceUrl).findFirst().orElse(FEED.toString());
        var advisory = new ArchiveAdvisory(id,source.storm().name(),revision,track.issuedAt(),official);
        byte[] trackData = retrieve(track.sourceUrl());
        byte[] coneData = coneUrl==null ? null : retrieve(coneUrl);
        return geometry(advisory,trackData,coneData,track.sourceUrl(),coneUrl,"CURRENT_ADVISORY");
    }

    private byte[] retrieve(String url) {
        try {
            return ProviderHttp.get(http,URI.create(url),"application/vnd.google-earth.kmz,application/zip",PRODUCT_LIMIT);
        } catch (RuntimeException failure) {
            return null;
        }
    }

    private AdvisoryGeometry geometry(ArchiveAdvisory advisory,byte[] trackData,byte[] coneData,String trackUrl,String coneUrl,String status) {
        NhcGeometry.Track track = null;
        IntelligenceEvent.Shape cone = null;
        if (trackData!=null) {
            try {
                track = NhcGeometry.track(trackData,advisory.stormId(),advisory.revision());
            } catch (IOException | RuntimeException invalid) {
                if (status.equals("HISTORICAL_ADVISORY")) throw new IllegalStateException("Invalid packaged NOAA track",invalid);
            }
        }
        if (coneData!=null) {
            try {
                cone = NhcGeometry.cone(coneData,advisory.stormId(),advisory.revision(),json,spatial);
            } catch (IOException | RuntimeException invalid) {
                if (status.equals("HISTORICAL_ADVISORY")) throw new IllegalStateException("Invalid packaged NOAA cone",invalid);
            }
        }
        return new AdvisoryGeometry(PUBLISHER,advisory,status,track==null ? null : track.observed(),
                track==null ? List.of() : track.forecast(),cone,trackUrl,coneUrl);
    }

    private static byte[] archiveProduct(JsonNode entry) throws IOException, NoSuchAlgorithmException {
        sourceUrl(entry.path("url").asString(),"/storm_graphics/api/");
        var filename = entry.path("file").asString();
        if (!filename.matches("(?:al|ep|cp)[0-9]{6}-[0-9]{3}[A-Z]?-(?:track|cone)[.]kmz")) throw new IOException("Invalid NOAA archive resource");
        byte[] raw = resource(filename,PRODUCT_LIMIT);
        if (!HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw)).equals(entry.path("sha256").asString())) {
            throw new IOException("NOAA archive checksum differs");
        }
        return raw;
    }

    private static byte[] resource(String file,int max) throws IOException {
        try (var input = new ClassPathResource(ROOT+file).getInputStream()) {
            byte[] raw = input.readNBytes(max+1);
            if (raw.length>max) throw new IOException("NOAA archive exceeds its bound");
            return raw;
        }
    }
}
