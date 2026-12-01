package com.nci.backend.intelligence;

import java.util.List;
import org.locationtech.jts.geom.Envelope;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/intelligence/exposure/population")
public class PopulationExposureController {
    private final PopulationExposure exposure;

    public PopulationExposureController(PopulationExposure exposure) {
        this.exposure = exposure;
    }

    @GetMapping
    public PopulationExposure.Dataset metadata(@RequestParam(defaultValue=PopulationExposure.DEFAULT_DATASET) String dataset) { return exposure.metadata(dataset); }

    @GetMapping("/datasets")
    public List<PopulationExposure.Dataset> datasets(@RequestParam(required=false) List<Double> bbox) {
        if (bbox==null) return exposure.datasets();
        if (bbox.size()!=4 || bbox.stream().anyMatch(value -> value==null || !Double.isFinite(value))
                || bbox.get(0)<-180 || bbox.get(2)>180 || bbox.get(1)<-90 || bbox.get(3)>90
                || bbox.get(0)>=bbox.get(2) || bbox.get(1)>=bbox.get(3)) {
            throw new IllegalArgumentException("Expected west,south,east,north in WGS84");
        }
        return exposure.discover(new Envelope(bbox.get(0),bbox.get(2),bbox.get(1),bbox.get(3)));
    }

    public record ComparisonRequest(IntelligenceEvent.Shape footprint,List<String> datasets) {}
    public record Comparison(String aggregation,List<PopulationExposure.Report> reports) {}

    @PostMapping("/compare")
    public ResponseEntity<Comparison> compare(@RequestBody ComparisonRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new Comparison("PER_DATASET",exposure.compare(request.footprint(),request.datasets())));
    }

    @PostMapping
    public ResponseEntity<PopulationExposure.Report> evaluate(@RequestParam(defaultValue=PopulationExposure.DEFAULT_DATASET) String dataset,
                                                               @RequestBody IntelligenceEvent.Shape footprint) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(exposure.evaluate(dataset,footprint));
    }
}
