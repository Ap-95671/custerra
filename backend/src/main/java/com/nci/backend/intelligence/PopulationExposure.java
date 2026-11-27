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
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class PopulationExposure {
    static final String MODEL = "population-cell-centers-v1";
    static final String DEFAULT_DATASET = "worldpop-npl-2020";
    private static final double EARTH_RADIUS_KM = 6371.0088;
    private static final float NO_DATA = -1;
    private final SpatialGeometry spatial;
    private record Product(String id,String geography,String hubId,String sourceSha256) {}
    private static final List<Product> PRODUCTS = List.of(
        new Product(DEFAULT_DATASET,"Nepal","50027","dd216a54aee0637675ef1965b93099a0e75b9921bcff9be698c32932fe0e80dd"),
        new Product("worldpop-btn-2020","Bhutan","49940","d026b05770deee2c30864157704d1775a20e839502be6c5271ba9f215fc4ddf5"));
    private final Map<String, Grid> grids;
    private final GeometryFactory geometry = new GeometryFactory();

    @org.springframework.beans.factory.annotation.Autowired
    public PopulationExposure(SpatialGeometry spatial) throws IOException {
        this.spatial = spatial;
        var loaded = new HashMap<String, Grid>();
        for (var product : PRODUCTS) loaded.put(product.id(), load(product.id()));
        this.grids = Map.copyOf(loaded);
    }

    PopulationExposure(SpatialGeometry spatial, Grid grid) {
        this.spatial = spatial;
        this.grids = Map.of(DEFAULT_DATASET,grid);
    }

    record Extent(double west, double south, double east, double north) {}
    record Dataset(String id,String version,String geography,String unit,int populationYear,Extent extent,
                   String source,String productUrl,String licenseUrl,String sourceSha256,String normalization) {}
    record Report(String method,String classification,Dataset dataset,Double estimatedPeople,
                  int mappedCells,int missingCells,double mappedAreaKm2,boolean extendsBeyondGrid,String coverage) {}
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
        return new Dataset(id,"WP00685 / 2020-09-16",product.geography(),"estimated residents per aggregated cell",2020,
                new Extent(grid.west(),grid.south(),grid.east(),grid.north()),
                "WorldPop, University of Southampton · Bondarenko, Kerr, Sorichetta and Tatem (2020)",
                "https://hub.worldpop.org/geodata/summary?id="+product.hubId(),
                "https://creativecommons.org/licenses/by/4.0/",
                product.sourceSha256(),
                "Sum of the available 3-arc-second estimates in each 10×10 block, approximately 1 km at the equator.");
    }

    Report evaluate(IntelligenceEvent.Shape footprint) {
        return evaluate(DEFAULT_DATASET,footprint);
    }

    Report evaluate(String datasetId,IntelligenceEvent.Shape footprint) {
        var grid = grid(datasetId);
        var metadata = metadata(datasetId);
        if (footprint == null || !("Polygon".equals(footprint.type()) || "MultiPolygon".equals(footprint.type()))) {
            throw new IllegalArgumentException("A WGS84 Polygon or MultiPolygon is required.");
        }
        Geometry polygon = spatial.read(footprint);
        var envelope = polygon.getEnvelopeInternal();
        var rasterEnvelope = new Envelope(grid.west(),grid.east(),grid.south(),grid.north());
        boolean clipped = !rasterEnvelope.covers(envelope);
        if (clipped && !rasterEnvelope.intersects(envelope)) {
            return new Report(MODEL,"POTENTIAL_EXPOSURE",metadata,null,0,0,0,true,"OUTSIDE_DATASET");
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
        return new Report(MODEL,"POTENTIAL_EXPOSURE",metadata,valid==0 ? null : sum,valid,missing,area,clipped,status);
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
            if (columns<1 || rows<1 || (long) columns*rows>1_000_000 || !Double.isFinite(west) || !Double.isFinite(north)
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
