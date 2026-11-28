package com.nci.backend.intelligence;

import java.io.DataInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.operation.overlayng.OverlayNG;
import org.locationtech.jts.operation.overlayng.OverlayNGRobust;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class PopulationExposure {
    static final String MODEL = "population-cell-centers-v1";
    static final String FRACTIONAL = "population-fractional-area-v1";
    static final String INDIA = "worldpop-ind-r2025a-2020";
    static final String DEFAULT_DATASET = "worldpop-npl-2020";
    private static final double EARTH_RADIUS_KM = 6371.0088;
    private static final float NO_DATA = -1;
    private final SpatialGeometry spatial;
    private record Product(String id,String geography,String hubId,String sourceSha256,int sourceResolutionArcSeconds) {}
    private static final List<Product> PRODUCTS = List.of(
        new Product(DEFAULT_DATASET,"Nepal","50027","dd216a54aee0637675ef1965b93099a0e75b9921bcff9be698c32932fe0e80dd",3),
        new Product("worldpop-btn-2020","Bhutan","49940","d026b05770deee2c30864157704d1775a20e839502be6c5271ba9f215fc4ddf5",3),
        new Product(INDIA,"India","77674","d8d7cc885f5e7e0e71bf1f909a13a1f398129af19c6b9ea631e7b9679dc7e55c",30));
    private static final class PublishedGrids {
        private static final Map<String,Grid> ALL = loadPublishedGrids();

        private static Map<String,Grid> loadPublishedGrids() {
            var loaded = new HashMap<String,Grid>();
            try {
                for (var product : PRODUCTS) loaded.put(product.id(),load(product.id()));
            } catch (IOException failure) {
                throw new java.io.UncheckedIOException("Could not load the packaged WorldPop grid",failure);
            }
            return Map.copyOf(loaded);
        }
    }
    private final Map<String, Grid> grids;
    private final GeometryFactory geometry = new GeometryFactory();

    @org.springframework.beans.factory.annotation.Autowired
    public PopulationExposure(SpatialGeometry spatial) {
        this.spatial = spatial;
        this.grids = PublishedGrids.ALL;
    }

    PopulationExposure(SpatialGeometry spatial, Grid grid) {
        this.spatial = spatial;
        this.grids = Map.of(DEFAULT_DATASET,grid);
    }

    record Extent(double west, double south, double east, double north) {}
    record Dataset(String id,String version,String geography,String unit,int populationYear,Extent extent,
                   String source,String productUrl,String licenseUrl,String sourceSha256,String normalization,
                   int sourceResolutionArcSeconds,double gridResolutionArcSeconds,boolean alpha) {}
    record Report(String method,String classification,Dataset dataset,Double estimatedPeople,
                  int mappedCells,int missingCells,double mappedAreaKm2,boolean extendsBeyondGrid,String coverage,
                  Double maskedAreaKm2,Double outsideRasterKm2,Double mappedAreaFraction) {}
    record Grid(int width,int height,double west,double north,double lonStep,double latStep,float[] estimates) {
        double east() { return west + lonStep*width; }
        double south() { return north - latStep*height; }
    }

    Dataset metadata() {
        return metadata(DEFAULT_DATASET);
    }

    List<Dataset> datasets() {
        return PRODUCTS.stream().map(Product::id).filter(grids::containsKey).map(this::metadata).toList();
    }

    Dataset metadata(String id) {
        var grid = grid(id);
        var product = PRODUCTS.stream().filter(item -> id.equals(item.id())).findFirst().orElseThrow();
        boolean india = INDIA.equals(id);
        return new Dataset(id,india ? "WP00840 / R2025A v1 alpha" : "WP00685 / 2020-09-16",
                product.geography(),india ? "estimated residents per native cell" : "estimated residents per aggregated cell",2020,
                new Extent(grid.west(),grid.south(),grid.east(),grid.north()),
                india ? "WorldPop, University of Southampton · Bondarenko et al. (2025)"
                      : "WorldPop, University of Southampton · Bondarenko, Kerr, Sorichetta and Tatem (2020)",
                "https://hub.worldpop.org/geodata/summary?id="+product.hubId(),
                "https://creativecommons.org/licenses/by/4.0/",product.sourceSha256(),
                india ? "Native 30-arc-second constrained estimates. This alpha release may change."
                      : "Sum of the available 3-arc-second estimates in each 10×10 block, approximately 1 km at the equator.",
                product.sourceResolutionArcSeconds(),grid.lonStep()*3600,india);
    }

    List<Dataset> discover(Envelope bounds) {
        return datasets().stream().filter(dataset -> {
            var extent = dataset.extent();
            return new Envelope(extent.west(),extent.east(),extent.south(),extent.north()).intersects(bounds);
        }).toList();
    }

    List<Report> compare(IntelligenceEvent.Shape footprint,List<String> datasetIds) {
        return compareGeometry(polygon(footprint),datasetIds);
    }

    List<Report> compareGeometry(Geometry polygon,List<String> datasetIds) {
        var ids = datasetIds == null || datasetIds.isEmpty()
                ? discover(polygon.getEnvelopeInternal()).stream().map(Dataset::id).toList()
                : datasetIds.stream().distinct().toList();
        if (ids.size() > PRODUCTS.size()) throw new IllegalArgumentException("Too many population datasets");
        return ids.stream().map(id -> fractional(id,polygon)).toList();
    }

    private Geometry polygon(IntelligenceEvent.Shape footprint) {
        if (footprint == null || !("Polygon".equals(footprint.type()) || "MultiPolygon".equals(footprint.type()))) {
            throw new IllegalArgumentException("A WGS84 Polygon or MultiPolygon is required.");
        }
        return spatial.read(footprint);
    }

    Report evaluate(IntelligenceEvent.Shape footprint) {
        return evaluate(DEFAULT_DATASET,footprint);
    }

    Report evaluate(String datasetId,IntelligenceEvent.Shape footprint) {
        var grid = grid(datasetId);
        var metadata = metadata(datasetId);
        Geometry polygon = polygon(footprint);
        if (INDIA.equals(datasetId)) return fractional(datasetId,polygon);
        var envelope = polygon.getEnvelopeInternal();
        var rasterEnvelope = new Envelope(grid.west(),grid.east(),grid.south(),grid.north());
        boolean clipped = !rasterEnvelope.covers(envelope);
        if (clipped && !rasterEnvelope.intersects(envelope)) {
            return new Report(MODEL,"POTENTIAL_EXPOSURE",metadata,null,0,0,0,true,"OUTSIDE_DATASET",null,null,null);
        }
        var prepared = PreparedGeometryFactory.prepare(polygon);
        int left = clamped(Math.ceil((envelope.getMinX()-grid.west())/grid.lonStep()-0.5),0,grid.width());
        int right = clamped(Math.floor((envelope.getMaxX()-grid.west())/grid.lonStep()-0.5),-1,grid.width()-1);
        int top = clamped(Math.ceil((grid.north()-envelope.getMaxY())/grid.latStep()-0.5),0,grid.height());
        int bottom = clamped(Math.floor((grid.north()-envelope.getMinY())/grid.latStep()-0.5),-1,grid.height()-1);
        double sum = 0;
        double area = 0;
        int valid = 0;
        int missing = 0;
        for (int row=top; row<=bottom; row++) {
            double latitude = grid.north()-(row+0.5)*grid.latStep();
            int rowCount = 0;
            for (int column=left; column<=right; column++) {
                double longitude = grid.west()+(column+0.5)*grid.lonStep();
                if (!prepared.covers(geometry.createPoint(new Coordinate(longitude,latitude)))) continue;
                float value = grid.estimates()[row*grid.width()+column];
                if (value == NO_DATA) { missing++; continue; }
                sum += value;
                valid++;
                rowCount++;
            }
            if (rowCount>0) {
                double cellNorth = Math.toRadians(grid.north()-row*grid.latStep());
                double cellSouth = Math.toRadians(grid.north()-(row+1)*grid.latStep());
                area += rowCount*EARTH_RADIUS_KM*EARTH_RADIUS_KM*Math.toRadians(grid.lonStep())*(Math.sin(cellNorth)-Math.sin(cellSouth));
            }
        }
        String status = valid==0 ? "NO_MAPPED_CELL_CENTERS" : clipped || missing>0 ? "PARTIAL" : "MAPPED_CELL_CENTERS";
        return new Report(MODEL,"POTENTIAL_EXPOSURE",metadata,valid==0 ? null : sum,valid,missing,area,clipped,status,null,null,null);
    }

    private Report fractional(String id,Geometry polygon) {
        var grid = grid(id);
        var dataset = metadata(id);
        var bounds = polygon.getEnvelopeInternal();
        var extent = new Envelope(grid.west(),grid.east(),grid.south(),grid.north());
        double footprintArea = sphericalArea(polygon);
        boolean clipped = !extent.covers(bounds);
        if (!extent.intersects(bounds)) {
            return new Report(FRACTIONAL,"POTENTIAL_EXPOSURE",dataset,null,0,0,0,true,
                    "OUTSIDE_DATASET",0.,footprintArea,0.);
        }

        int left = clamped(Math.floor((bounds.getMinX()-grid.west())/grid.lonStep()),0,grid.width());
        int right = clamped(Math.ceil((bounds.getMaxX()-grid.west())/grid.lonStep()),0,grid.width());
        int top = clamped(Math.floor((grid.north()-bounds.getMaxY())/grid.latStep()),0,grid.height());
        int bottom = clamped(Math.ceil((grid.north()-bounds.getMinY())/grid.latStep()),0,grid.height());
        if ((long)(right-left)*(bottom-top)>250_000 || polygon.getNumPoints()>6_000) {
            throw new IllegalArgumentException("The fractional population query exceeds its geometry or cell limit.");
        }

        var prepared = PreparedGeometryFactory.prepare(polygon);
        double sum = 0, mapped = 0, masked = 0;
        int mappedCells = 0, missingCells = 0;
        for (int row=top; row<bottom; row++) {
            double north = grid.north()-row*grid.latStep();
            double south = grid.north()-(row+1)*grid.latStep();
            double cellArea = EARTH_RADIUS_KM*EARTH_RADIUS_KM*Math.toRadians(grid.lonStep())
                    *(Math.sin(Math.toRadians(north))-Math.sin(Math.toRadians(south)));
            for (int column=left; column<right; column++) {
                double west = grid.west()+column*grid.lonStep();
                double east = grid.west()+(column+1)*grid.lonStep();
                var cell = geometry.toGeometry(new Envelope(west,east,south,north));
                if (!prepared.intersects(cell)) continue;
                double overlap = prepared.covers(cell) ? cellArea
                        : Math.min(cellArea,sphericalArea(OverlayNGRobust.overlay(polygon,cell,OverlayNG.INTERSECTION)));
                if (overlap <= cellArea*1e-10) continue;
                float value = grid.estimates()[row*grid.width()+column];
                if (value==NO_DATA) {
                    missingCells++;
                    masked += overlap;
                } else {
                    mappedCells++;
                    mapped += overlap;
                    sum += value*(overlap/cellArea);
                }
            }
        }
        double outside = clipped ? Math.max(0,footprintArea-mapped-masked) : 0;
        String coverage = mappedCells==0 ? "NO_MAPPED_CELLS" : clipped || missingCells>0 ? "PARTIAL" : "MAPPED_CELLS";
        return new Report(FRACTIONAL,"POTENTIAL_EXPOSURE",dataset,mappedCells==0 ? null : sum,mappedCells,
                missingCells,mapped,clipped,coverage,masked,outside,footprintArea>0 ? Math.min(1,mapped/footprintArea) : 0);
    }

    // Integrate the spherical surface area along straight WGS84-coordinate edges, including polygon holes.
    private static double sphericalArea(Geometry area) {
        if (area instanceof Polygon polygon) {
            double result = ringArea(polygon.getExteriorRing());
            for (int index=0; index<polygon.getNumInteriorRing(); index++) result -= ringArea(polygon.getInteriorRingN(index));
            return Math.max(0,result);
        }
        if (area instanceof org.locationtech.jts.geom.GeometryCollection) {
            double result = 0;
            for (int index=0; index<area.getNumGeometries(); index++) result += sphericalArea(area.getGeometryN(index));
            return result;
        }
        return 0;
    }

    private static double ringArea(LineString ring) {
        double result = 0;
        double origin = Math.sin(Math.toRadians(ring.getCoordinateN(0).y));
        for (int index=1; index<ring.getNumPoints(); index++) {
            var a = ring.getCoordinateN(index-1);
            var b = ring.getCoordinateN(index);
            double delta = Math.toRadians((b.y-a.y)/2);
            double meanSin = Math.sin(Math.toRadians((b.y+a.y)/2))*(delta==0 ? 1 : Math.sin(delta)/delta);
            result += Math.toRadians(b.x-a.x)*(meanSin-origin);
        }
        return Math.abs(result)*EARTH_RADIUS_KM*EARTH_RADIUS_KM;
    }

    private Grid grid(String dataset) {
        var grid = grids.get(dataset);
        if (grid == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return grid;
    }

    private static int clamped(double value,int minimum,int maximum) { return (int)Math.max(minimum,Math.min(maximum,value)); }

    private static Grid load(String id) throws IOException {
        var source = new ClassPathResource("exposure/"+id+"-1km.cpg.gz");
        try (var input = new DataInputStream(new java.io.BufferedInputStream(new GZIPInputStream(source.getInputStream())))) {
            if (input.readInt()!=0x43504731) throw new IOException("Unexpected population grid encoding");
            int columns = input.readInt();
            int rows = input.readInt();
            double west = input.readDouble();
            double north = input.readDouble();
            double lonStep = input.readDouble();
            double latStep = input.readDouble();
            if (columns<1 || rows<1 || (long) columns*rows>13_000_000 || !Double.isFinite(west) || !Double.isFinite(north)
                    || !(lonStep>0 && latStep>0) || west< -180 || west+columns*lonStep>180 || north>90 || north-rows*latStep< -90) {
                throw new IOException("Invalid population grid dimensions or extent");
            }
            float[] cells = new float[columns*rows];
            for (int index=0; index<cells.length; index++) {
                var cell = input.readFloat();
                if (!Float.isFinite(cell) || (cell!=NO_DATA && cell<0)) throw new IOException("Invalid population grid cell");
                cells[index] = cell;
            }
            if (input.read()!=-1) throw new IOException("Unexpected trailing data in population grid");
            return new Grid(columns,rows,west,north,lonStep,latStep,cells);
        }
    }
}
