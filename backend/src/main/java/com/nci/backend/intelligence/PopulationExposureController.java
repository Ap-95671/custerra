package com.nci.backend.intelligence;

import java.util.List;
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
    public List<PopulationExposure.Dataset> datasets() { return exposure.datasets(); }

    @PostMapping
    public ResponseEntity<PopulationExposure.Report> evaluate(@RequestParam(defaultValue=PopulationExposure.DEFAULT_DATASET) String dataset,
                                                               @RequestBody IntelligenceEvent.Shape footprint) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(exposure.evaluate(dataset,footprint));
    }
}
