package com.nci.backend.intelligence;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/intelligence/exposure/infrastructure")
public class InfrastructureExposureController {
    private final AirportExposure airports;

    public InfrastructureExposureController(AirportExposure airports) {
        this.airports=airports;
    }

    @PostMapping("/airports")
    public ResponseEntity<AirportExposure.Report> airports(@RequestBody IntelligenceEvent.Shape footprint) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(airports.assess(footprint));
    }
}
