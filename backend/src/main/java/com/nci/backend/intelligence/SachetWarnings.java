package com.nci.backend.intelligence;

import static javax.xml.XMLConstants.ACCESS_EXTERNAL_DTD;
import static javax.xml.XMLConstants.ACCESS_EXTERNAL_SCHEMA;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import javax.xml.parsers.DocumentBuilderFactory;

import com.nci.backend.provider.ProviderException;
import com.nci.backend.provider.ProviderHttp;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.w3c.dom.Element;
import org.xml.sax.helpers.DefaultHandler;
import tools.jackson.databind.ObjectMapper;

@Component
public class SachetWarnings {
    static final String RSS = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml";
    static final String CAP = "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=";
    static final String SOURCE = "SACHET";
    private static final String NS = "urn:oasis:names:tc:emergency:cap:1.2";
    private static final int CAP_LIMIT = 12;
    private static final String XML = "application/xml, text/xml";
    private record Entry(String identifier) {}
    private record Index(String etag, List<Entry> entries) {}
    private record CachedAlert(String etag, List<IntelligenceEvent> events, Instant checkedAt) {}
    private final Map<String, CachedAlert> documents = new ConcurrentHashMap<>();
    private final RestClient client;
    private final Clock clock;
    private final ObjectMapper json;
    private final SpatialGeometry spatial;
    private final boolean enabled;
    private Index index;
    private IntelligenceFeed.Snapshot snapshot;
    private Instant refreshAt = Instant.MIN;
    private Instant retryAt = Instant.MIN;
    private int failures;

    @Autowired
    public SachetWarnings(Clock clock, ObjectMapper json, SpatialGeometry spatial,
            @Value("${SACHET_REPUBLICATION_APPROVED:false}") boolean enabled) {
        this(ProviderHttp.client(1200, 2200), clock, json, spatial, enabled);
    }

    SachetWarnings(RestClient client, Clock clock, ObjectMapper json, SpatialGeometry spatial, boolean enabled) {
        this.client = client;
        this.clock = clock;
        this.json = json;
        this.spatial = spatial;
        this.enabled = enabled;
    }

    boolean enabled() { return enabled; }

    public synchronized IntelligenceFeed.Snapshot fetch() {
        if (!enabled) return unavailable("PUBLICATION_PERMISSION_REQUIRED");
        var now = clock.instant();
        if (now.isBefore(refreshAt)) return snapshot;
        if (now.isBefore(retryAt)) return unavailable("PROVIDER_UNAVAILABLE_OR_BACKOFF");
        try {
            var rss = ProviderHttp.getConditional(client, URI.create(RSS), XML, 512_000, index == null ? null : index.etag());
            if (!rss.notModified()) index = new Index(rss.etag(), parseIndex(rss.body()));
            var entries = index.entries().stream().limit(CAP_LIMIT).toList();
            var expected = entries.stream().map(Entry::identifier).toList();
            documents.keySet().retainAll(expected);
            var events = new LinkedHashMap<String, IntelligenceEvent>();
            int rejected = 0;
            try (var workers = Executors.newFixedThreadPool(4)) {
                var reads = entries.stream().map(entry -> workers.submit(() -> document(entry))).toList();
                for (var read : reads) {
                    try {
                        for (var event : read.get()) events.merge(event.id(), event,
                                (older, newer) -> newer.updatedAt().isAfter(older.updatedAt()) ? newer : older);
                    } catch (java.util.concurrent.ExecutionException failed) { rejected++; }
                }
            }
            if (!entries.isEmpty() && rejected == entries.size()) throw new ProviderException(false);
            var checked = clock.instant();
            IntelligenceFeed.applyReferences(events, checked);
            snapshot = new IntelligenceFeed.Snapshot(SOURCE, checked, "PARTIAL", new ArrayList<>(events.values()),
                    List.of("NDMA SACHET summary of up to 12 recent CAP documents from the national RSS index.",
                            "Original alert language is preserved. Geographic matching requires an inline CAP polygon.",
                            "REJECTED_ITEMS: " + rejected, "PAGE_LIMIT_OR_PAGINATION: " + (index.entries().size() > CAP_LIMIT)));
            refreshAt = checked.plusSeconds(120);
            failures = 0;
            return snapshot;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return unavailable("PROVIDER_INTERRUPTED");
        } catch (RuntimeException failed) {
            failures = Math.min(failures + 1, 5);
            retryAt = clock.instant().plusSeconds(Math.min(900, 120L << (failures - 1)));
            return unavailable("PROVIDER_UNAVAILABLE_OR_BACKOFF");
        }
    }

    private List<IntelligenceEvent> document(Entry entry) {
        var cached = documents.get(entry.identifier());
        var now = clock.instant();
        // Short cache between RSS refreshes, then revalidate against the document ETag.
        if (cached != null && now.isBefore(cached.checkedAt().plusSeconds(240))) return cached.events();
        var uri = URI.create(CAP + entry.identifier());
        var response = ProviderHttp.getConditional(client, uri, XML, 256_000, cached == null ? null : cached.etag());
        var checked = clock.instant();
        var events = response.notModified() ? cached.events().stream().map(event -> event.retrieved(checked)).toList()
                : parseCap(response.body(), uri, checked);
        documents.put(entry.identifier(), new CachedAlert(response.etag(), events, checked));
        return events;
    }

    private static IntelligenceFeed.Snapshot unavailable(String reason) {
        return new IntelligenceFeed.Snapshot(SOURCE, null, "UNAVAILABLE", List.of(), List.of(reason));
    }

    private static List<Entry> parseIndex(byte[] bytes) {
        var rss = xml(bytes);
        if (!"rss".equals(rss.getTagName())) throw new ProviderException(false);
        var channels = children(rss, "channel");
        if (channels.size() != 1) throw new ProviderException(false);
        var items = children(channels.getFirst(), "item");
        if (items.size() > 200) throw new ProviderException(false);
        var entries = new LinkedHashSet<Entry>();
        for (var item : items) {
            var id = value(item, "guid", 40);
            if (id.matches("[0-9]{1,24}") && (CAP + id).equals(value(item, "link", 200))) entries.add(new Entry(id));
        }
        if (!items.isEmpty() && entries.isEmpty()) throw new ProviderException(false);
        return List.copyOf(entries);
    }

    List<IntelligenceEvent> parseCap(byte[] bytes, URI source, Instant now) {
        var alert = xml(bytes);
        if (!NS.equals(alert.getNamespaceURI()) || !"alert".equals(alert.getLocalName())) throw new ProviderException(false);
        if (!"Actual".equals(value(alert, "status", 20)) || !"Public".equals(value(alert, "scope", 20))) return List.of();
        String message = value(alert, "msgType", 20);
        if (!Set.of("Alert", "Update", "Cancel").contains(message)) return List.of();
        String id = required(alert, "identifier", 250);
        String sender = required(alert, "sender", 250);
        var issued = time(alert, "sent");
        if (issued == null || issued.isAfter(now.plusSeconds(300))) throw new ProviderException(false);
        var references = Arrays.stream(value(alert, "references", 6000).split("\\s+")).map(ref -> ref.split(",", -1))
                .filter(parts -> parts.length == 3 && sender.equals(parts[0]) && !parts[1].isBlank() && parts[1].length() <= 250)
                .map(parts -> parts[1]).distinct().limit(50).toList();
        var infos = children(alert, "info");
        if (infos.size() > 16) throw new ProviderException(false);
        var preferred = infos.stream().filter(info -> value(info, "language", 30).toLowerCase(Locale.ROOT).matches("en(?:[-_].*)?"))
                .findFirst().orElse(infos.isEmpty() ? null : infos.getFirst());
        if (preferred == null && !"Cancel".equals(message)) throw new ProviderException(false);
        var title = preferred == null ? "Alert cancellation" : required(preferred, "event", 200);
        var displayTitle = preferred == null ? title : value(preferred, "headline", 600);
        var expires = preferred == null ? null : time(preferred, "expires");
        var effective = preferred == null ? null : time(preferred, "effective");
        if (expires != null && expires.isBefore(issued)) throw new ProviderException(false);
        var areas = preferred == null ? List.<Element>of() : children(preferred, "area");
        if (areas.size() > 100) throw new ProviderException(false);
        String area = areas.stream().map(element -> value(element, "areaDesc", 300)).filter(desc -> !desc.isBlank())
                .distinct().collect(java.util.stream.Collectors.joining("; "));
        String website = source.toString();
        var shape = polygon(areas);
        var authority = preferred == null ? "" : value(preferred, "senderName", 200);
        var category = title.toLowerCase(Locale.ROOT).contains("watch") ? "OFFICIAL_WATCH"
                : title.toLowerCase(Locale.ROOT).contains("advisory") ? "OFFICIAL_ADVISORY" : "OFFICIAL_WARNING";
        return List.of(new IntelligenceEvent(id, SOURCE, IntelligenceFeed.hazard(title), category,
                displayTitle.isBlank() ? title : displayTitle, value(preferred, "description", 12_000),
                value(preferred, "severity", 40), value(preferred, "urgency", 40), value(preferred, "certainty", 40),
                value(preferred, "language", 30), authority.isBlank() ? "NDMA SACHET" : authority, message, "CURRENT",
                issued, effective, expires, issued, now, area, website, shape, references,
                List.of(new IntelligenceEvent.SourceLink(SOURCE, website)), List.of(),
                Map.of("capSender", sender, "event", title, "instruction", value(preferred, "instruction", 8_000),
                        "geometryStatus", shape == null ? "AREA_TEXT_ONLY" : "SOURCE_GEOMETRY")));
    }

    private IntelligenceEvent.Shape polygon(List<Element> areas) {
        var coordinates = json.createArrayNode();
        int vertices = 0;
        try {
            for (var area : areas) for (var polygon : children(area, "polygon")) {
                var ring = json.createArrayNode();
                for (String pair : polygon.getTextContent().strip().split("\\s+")) {
                    String[] point = pair.split(",");
                    if (point.length != 2 || ++vertices > 20_000) return null;
                    ring.add(json.createArrayNode().add(Double.parseDouble(point[1])).add(Double.parseDouble(point[0])));
                }
                coordinates.add(json.createArrayNode().add(ring));
            }
            if (coordinates.isEmpty()) return null;
            var shape = coordinates.size() == 1
                    ? new IntelligenceEvent.Shape("Polygon", coordinates.get(0))
                    : new IntelligenceEvent.Shape("MultiPolygon", coordinates);
            spatial.read(shape);
            return shape;
        } catch (RuntimeException invalid) { return null; }
    }

    private static Element xml(byte[] bytes) {
        try {
            var factory = DocumentBuilderFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setXIncludeAware(false);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setAttribute(ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(ACCESS_EXTERNAL_SCHEMA, "");
            var parser = factory.newDocumentBuilder();
            parser.setErrorHandler(new DefaultHandler());
            return parser.parse(new ByteArrayInputStream(bytes)).getDocumentElement();
        } catch (Exception invalid) { throw new ProviderException(false); }
    }

    private static List<Element> children(Element element, String name) {
        var result = new ArrayList<Element>();
        for (var child = element.getFirstChild(); child != null; child = child.getNextSibling())
            if (child instanceof Element e && name.equals(e.getLocalName()) && Objects.equals(element.getNamespaceURI(), e.getNamespaceURI()))
                result.add(e);
        return result;
    }

    private static String value(Element element, String name, int max) {
        if (element == null) return "";
        var values = children(element, name);
        if (values.isEmpty()) return "";
        String value = values.getFirst().getTextContent();
        if (value.length() > max) throw new ProviderException(false);
        return value.strip();
    }

    private static String required(Element element, String name, int max) {
        var value = value(element, name, max);
        if (value.isBlank()) throw new ProviderException(false);
        return value;
    }

    private static Instant time(Element element, String name) {
        String value = value(element, name, 60);
        return value.isBlank() ? null : OffsetDateTime.parse(value).toInstant();
    }
}
