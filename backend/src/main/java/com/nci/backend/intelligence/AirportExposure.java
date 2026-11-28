package com.nci.backend.intelligence;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.zip.GZIPInputStream;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.locationtech.jts.index.strtree.STRtree;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
public class AirportExposure {
    private static final int EXAMPLE_LIMIT=250;
    private static final Dataset DATASET=new Dataset("OurAirports","1e084138da34cf3497ced75ab0077dab8bed531b",
            "https://github.com/davidmegginson/ourairports-data/tree/1e084138da34cf3497ced75ab0077dab8bed531b",
            "https://github.com/davidmegginson/ourairports-data/blob/1e084138da34cf3497ced75ab0077dab8bed531b/LICENSE",
            "fe8548a0c8c63e868ab9575614d7ebc14c625119c1e4d2b065432ed930ce00fb","2026-11-28");
    public record Dataset(String publisher,String version,String sourceUrl,String licenseUrl,String sourceSha256,String snapshotDate) {}
    public record Airport(String id,String name,String country,String size,double latitude,double longitude) {}
    public record Report(String classification,String coverage,Instant assessedAt,Dataset dataset,int matchedRecords,
                         boolean examplesLimited,List<Airport> airports) {}

    private final STRtree index;
    private final SpatialGeometry spatial;
    private final Clock clock;

    public AirportExposure(SpatialGeometry spatial,Clock clock,ObjectMapper json) throws IOException {
        this.spatial=spatial;
        this.clock=clock;
        index=new STRtree();
        try (var stream=new ClassPathResource("infrastructure/ourairports-2026-11-28.jsonl.gz").getInputStream();
             var rows=new BufferedReader(new InputStreamReader(new GZIPInputStream(stream),StandardCharsets.UTF_8))) {
            int count=0;
            for (String line=rows.readLine(); line!=null; line=rows.readLine()) {
                if (++count>100_000 || line.length()>3000) throw new IOException("Airport catalogue limit exceeded");
                var airport=json.readValue(line,Airport.class);
                if (!Double.isFinite(airport.longitude()) || Math.abs(airport.longitude())>180
                        || !Double.isFinite(airport.latitude()) || Math.abs(airport.latitude())>90) {
                    throw new IOException("Invalid airport catalogue coordinate");
                }
                index.insert(new Envelope(airport.longitude(),airport.longitude(),airport.latitude(),airport.latitude()),airport);
            }
            if (count!=48_069) throw new IOException("Unexpected airport catalogue record count");
        }
        index.build();
    }

    Report assess(IntelligenceEvent.Shape footprint) {
        if (footprint==null || !List.of("Polygon","MultiPolygon").contains(footprint.type())) throw new IllegalArgumentException("Expected a footprint polygon");
        return assess(spatial.read(footprint));
    }

    Report assess(Geometry footprint) {
        var bounds=footprint.getEnvelopeInternal();
        var prepared=PreparedGeometryFactory.prepare(footprint);
        var matches=new LinkedHashMap<String,Airport>();
        for (double shift : new double[]{-360,0,360}) {
            var envelope=new Envelope(bounds);
            envelope.translate(-shift,0);
            for (var found:index.query(envelope)) {
                var airport=(Airport)found;
                var point=footprint.getFactory().createPoint(new Coordinate(airport.longitude()+shift,airport.latitude()));
                if (prepared.covers(point)) matches.putIfAbsent(airport.id(),airport);
            }
        }
        var examples=matches.values().stream().sorted(Comparator.comparing(Airport::name).thenComparing(Airport::id)).limit(EXAMPLE_LIMIT).toList();
        return new Report("POTENTIAL_GEOGRAPHIC_EXPOSURE","PARTIAL_INVENTORY",clock.instant(),DATASET,matches.size(),matches.size()>EXAMPLE_LIMIT,examples);
    }
}
