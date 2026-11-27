package com.nci.backend.intelligence;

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
    public PopulationExposure.Dataset metadata() { return exposure.metadata(); }

    @PostMapping
    public ResponseEntity<PopulationExposure.Report> evaluate(@RequestBody IntelligenceEvent.Shape footprint) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(exposure.evaluate(footprint));
    }
}
