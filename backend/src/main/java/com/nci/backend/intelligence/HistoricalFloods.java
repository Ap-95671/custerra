package com.nci.backend.intelligence;

import com.nci.backend.hazard.service.GeoDistance;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.io.ParseException;
import org.locationtech.jts.io.WKTReader;
import org.locationtech.jts.operation.distance.DistanceOp;
import org.locationtech.jts.operation.union.UnaryUnionOp;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class HistoricalFloods {
    private static final Duration WINDOW = Duration.ofHours(1);
    private static final double NEAR_METRES = 100;
    private static final String ROOT = "historical-flood/";
    private static final String CLASSIFICATION = "HISTORICAL_MAPPED_EVIDENCE";
    private final GeometryFactory factory = new GeometryFactory();
    private final GeoDistance distance = new GeoDistance();
    private final PopulationExposure population;
    private final Map<Integer,LoadedScene> scenes;

    public record Scene(int id,int version,String activation,String area,Instant acquiredAt,Instant deliveredAt,
                        String sensor,List<String> processingMethods,String sourceUrl,String productUrl,String attribution,
                        String useTerms,String sha256,boolean footprintAvailable,boolean qualityMaskAvailable,
                        boolean sourceImageryAvailable) {}
    private record LoadedScene(Scene info,Geometry boundary,Geometry mapped,List<IntelligenceEvent.Shape> footprints) {}
    public record SceneDetail(String classification,Scene scene,IntelligenceEvent.Shape boundary,
                              List<IntelligenceEvent.Shape> footprints) {}
    public record Waypoint(Double longitude,Double latitude,Instant at) {}
    public record Segment(int index,String status,Double lengthWithinMetres,Double closestMappedMetres) {}
    public record WaypointMatch(int index,String status,Double closestMappedMetres) {}
    public record RouteAssessment(String classification,Scene scene,long comparisonWindowMinutes,double nearDistanceMetres,
                                  List<Segment> segments,List<WaypointMatch> waypoints) {}
    public record Exposure(String classification,Scene scene,String coverage,List<PopulationExposure.Report> population) {}

    public HistoricalFloods(ObjectMapper json,SpatialGeometry spatial,PopulationExposure population,
                            @Value("${custerra.historical-flood.enabled:true}") boolean enabled)
            throws IOException, ParseException, NoSuchAlgorithmException {
        this.population = population;
        if (!enabled) {
            this.scenes = Map.of();
            return;
        }
        var catalog = json.readTree(read("catalog.json",64_000));
        if (catalog.path("schemaVersion").asInt()!=1) throw new IOException("Unsupported historical flood catalog");
        var boundary = new WKTReader(factory).read(catalog.path("nominalAreaWkt").asString());
        if (!boundary.isValid() || boundary.isEmpty()) throw new IOException("Invalid historical flood AOI");
        var loaded = new LinkedHashMap<Integer,LoadedScene>();
        for (var entry : catalog.path("scenes")) {
            var scene = load(catalog,entry,boundary,json,spatial);
            if (loaded.putIfAbsent(scene.info().id(),scene)!=null) throw new IOException("Duplicate flood scene ID");
        }
        this.scenes = java.util.Collections.unmodifiableMap(loaded);
    }

    private LoadedScene load(JsonNode catalog,JsonNode entry,Geometry boundary,ObjectMapper json,SpatialGeometry spatial)
            throws IOException, NoSuchAlgorithmException {
        var file = entry.path("file").asString();
        if (!file.matches("[A-Za-z0-9-]+[.]geojson")) throw new IOException("Invalid historical flood resource");
        var expected = entry.path("sha256").asString();
        var resource = new ClassPathResource(ROOT+file);
        var footprints = new ArrayList<IntelligenceEvent.Shape>();
        var methods = new java.util.TreeSet<String>();
        Geometry mapped = null;
        if (resource.exists()) {
            byte[] raw = read(file,4_000_000);
            if (!HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw)).equals(expected)) {
                throw new IOException("Historical flood source checksum differs");
            }
            var source = json.readTree(raw);
            if (!"FeatureCollection".equals(source.path("type").asString())
                    || !"urn:ogc:def:crs:OGC:1.3:CRS84".equals(source.path("crs").path("properties").path("name").asString())
                    || !source.path("features").isArray() || source.path("features").size()>512) {
                throw new IOException("Unexpected historical flood coordinate system or record count");
            }
            var areas = new ArrayList<Geometry>();
            for (var feature : source.path("features")) {
                var properties = feature.path("properties");
                if (!"5-Flood".equals(properties.path("event_type").asString())
                        || !"Flooded area".equals(properties.path("notation").asString())) continue;
                var shape = json.treeToValue(feature.path("geometry"),IntelligenceEvent.Shape.class);
                if (!List.of("Polygon","MultiPolygon").contains(shape.type())) throw new IOException("Invalid flood footprint");
                var polygon = spatial.read(shape);
                areas.add(polygon);
                footprints.add(shape);
                var method = properties.path("det_method").asString();
                if (!method.isBlank()) methods.add(method);
            }
            if (areas.isEmpty()) throw new IOException("No mapped flood footprints in historical product");
            mapped = UnaryUnionOp.union(areas);
        }
        var info = new Scene(entry.path("productId").asInt(),entry.path("version").asInt(),
                catalog.path("activation").asString(),catalog.path("area").asString(),
                Instant.parse(entry.path("acquiredAt").asString()),Instant.parse(entry.path("deliveredAt").asString()),
                entry.path("sensor").asString(),List.copyOf(methods),catalog.path("sourceUrl").asString(),
                entry.path("release").asString(),catalog.path("attribution").asString(),catalog.path("useTerms").asString(),
                expected,mapped!=null,false,false);
        return new LoadedScene(info,boundary,mapped,List.copyOf(footprints));
    }

    private static byte[] read(String file,int limit) throws IOException {
        try (var in = new ClassPathResource(ROOT+file).getInputStream()) {
            byte[] data = in.readNBytes(limit+1);
            if (data.length>limit) throw new IOException("Historical flood resource exceeds its bound");
            return data;
        }
    }

    List<Scene> list() {
        return scenes.values().stream().map(LoadedScene::info).toList();
    }

    SceneDetail detail(int id,ObjectMapper json) {
        var scene = scene(id);
        var coordinates = json.createArrayNode();
        var ring = coordinates.addArray();
        for (var point : scene.boundary().getCoordinates()) ring.addArray().add(point.x).add(point.y);
        return new SceneDetail(CLASSIFICATION,scene.info(),new IntelligenceEvent.Shape("Polygon",coordinates),scene.footprints());
    }

    Exposure exposure(int id) {
        var scene = scene(id);
        if (scene.mapped()==null) return new Exposure(CLASSIFICATION,scene.info(),"FOOTPRINT_UNAVAILABLE",List.of());
        var reports = population.compareGeometry(scene.mapped(),null);
        return new Exposure(CLASSIFICATION,scene.info(),reports.isEmpty() ? "NO_POPULATION_DATASET" : "ASSESSED",reports);
    }

    AirportExposure.Report infrastructure(int id,AirportExposure airports) {
        var scene = scene(id);
        if (scene.mapped()==null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        return airports.assess(scene.mapped());
    }

    RouteAssessment route(int id,List<Waypoint> points) {
        var scene = scene(id);
        if (points==null || points.size()<2 || points.size()>100) throw new IllegalArgumentException("Expected 2 to 100 timed waypoints");
        var segments = new ArrayList<Segment>();
        var waypoints = new ArrayList<WaypointMatch>();
        Instant earliest = scene.info().acquiredAt().minus(WINDOW), latest = scene.info().acquiredAt().plus(WINDOW);
        Waypoint previous = null;
        for (int index=0; index<points.size(); index++) {
            var point = points.get(index);
            if (point==null || point.at()==null || point.longitude()==null || point.latitude()==null || !Double.isFinite(point.longitude()) || Math.abs(point.longitude())>180
                    || !Double.isFinite(point.latitude()) || Math.abs(point.latitude())>85) {
                throw new IllegalArgumentException("Invalid timed waypoint");
            }
            waypoints.add(waypoint(index,point,scene,earliest,latest));
            if (previous!=null) {
                if (!point.at().isAfter(previous.at()) || Duration.between(previous.at(),point.at()).compareTo(Duration.ofDays(1))>0
                        || Math.abs(point.longitude()-previous.longitude())>180
                        || distance.kilometers(previous.latitude(),previous.longitude(),point.latitude(),point.longitude())>900) {
                    throw new IllegalArgumentException("Unsupported route segment");
                }
                segments.add(segment(index-1,previous,point,scene,earliest,latest));
            }
            previous = point;
        }
        return new RouteAssessment(CLASSIFICATION,scene.info(),WINDOW.toMinutes(),NEAR_METRES,List.copyOf(segments),List.copyOf(waypoints));
    }

    private WaypointMatch waypoint(int index,Waypoint point,LoadedScene scene,Instant earliest,Instant latest) {
        if (scene.mapped()==null) return new WaypointMatch(index,"FOOTPRINT_UNAVAILABLE",null);
        if (point.at().isBefore(earliest) || point.at().isAfter(latest)) return new WaypointMatch(index,"OUTSIDE_SCENE_WINDOW",null);
        var geometry = factory.createPoint(new Coordinate(point.longitude(),point.latitude()));
        if (!scene.boundary().covers(geometry)) return new WaypointMatch(index,"OUTSIDE_NOMINAL_AREA",null);
        if (scene.mapped().covers(geometry)) return new WaypointMatch(index,"MAPPED_INTERSECTION",0.);
        double nearest = nearestMetres(geometry,scene.mapped());
        return new WaypointMatch(index,nearStatus(nearest),nearest);
    }

    private Segment segment(int index,Waypoint start,Waypoint end,LoadedScene scene,Instant earliest,Instant latest) {
        if (scene.mapped()==null) return new Segment(index,"FOOTPRINT_UNAVAILABLE",null,null);
        if (start.at().isAfter(latest) || end.at().isBefore(earliest)) return new Segment(index,"OUTSIDE_SCENE_WINDOW",null,null);
        var a = interpolate(start,end,start.at().isBefore(earliest) ? earliest : start.at());
        var b = interpolate(start,end,end.at().isAfter(latest) ? latest : end.at());
        Geometry piece = a.equals2D(b) ? factory.createPoint(a) : factory.createLineString(new Coordinate[]{a,b});
        if (!scene.boundary().getEnvelopeInternal().intersects(piece.getEnvelopeInternal())) {
            return new Segment(index,"OUTSIDE_NOMINAL_AREA",null,null);
        }
        var clipped = scene.boundary().intersection(piece);
        if (clipped.isEmpty()) return new Segment(index,"OUTSIDE_NOMINAL_AREA",null,null);
        var intersection = clipped.intersection(scene.mapped());
        if (!intersection.isEmpty()) {
            double length = lengthMetres(intersection);
            return new Segment(index,length>0.01 ? "MAPPED_INTERSECTION" : "TOUCHES_MAPPED_BOUNDARY",length,0.);
        }
        double nearest = nearestMetres(clipped,scene.mapped());
        return new Segment(index,nearStatus(nearest),0.,nearest);
    }

    private static Coordinate interpolate(Waypoint start,Waypoint end,Instant at) {
        double fraction = (double) Duration.between(start.at(),at).toNanos()/Duration.between(start.at(),end.at()).toNanos();
        return new Coordinate(start.longitude()+(end.longitude()-start.longitude())*fraction,
                start.latitude()+(end.latitude()-start.latitude())*fraction);
    }

    private String nearStatus(double metres) {
        return metres<=NEAR_METRES ? "NEAR_MAPPED_FLOOD" : "NO_MAPPED_INTERSECTION";
    }

    private double nearestMetres(Geometry a,Geometry b) {
        var coordinates = DistanceOp.nearestPoints(a,b);
        return metres(coordinates[0],coordinates[1]);
    }

    private double lengthMetres(Geometry geometry) {
        if (geometry instanceof org.locationtech.jts.geom.LineString line) {
            double total = 0;
            for (int index=1; index<line.getNumPoints(); index++) {
                total += metres(line.getCoordinateN(index-1),line.getCoordinateN(index));
            }
            return total;
        }
        if (geometry instanceof org.locationtech.jts.geom.GeometryCollection) {
            double total = 0;
            for (int index=0; index<geometry.getNumGeometries(); index++) total += lengthMetres(geometry.getGeometryN(index));
            return total;
        }
        return 0;
    }

    private double metres(Coordinate a,Coordinate b) {
        return 1000*distance.kilometers(a.y,a.x,b.y,b.x);
    }

    private LoadedScene scene(int id) {
        var scene = scenes.get(id);
        if (scene==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return scene;
    }
}
