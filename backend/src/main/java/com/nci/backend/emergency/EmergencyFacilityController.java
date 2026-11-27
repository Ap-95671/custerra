package com.nci.backend.emergency;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/intelligence/emergency")
public class EmergencyFacilityController {
    private final EmergencyFacilities facilities;

    public EmergencyFacilityController(EmergencyFacilities facilities) {
        this.facilities = facilities;
    }

    @GetMapping("/facilities")
    public ResponseEntity<EmergencyFacilities.Directory> nearby(
            @RequestParam EmergencyFacilities.Category category,
            @RequestParam @Min(-900) @Max(900) int latitudeCell,
            @RequestParam @Min(-1800) @Max(1800) int longitudeCell) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(facilities.nearby(category, latitudeCell, longitudeCell));
    }
}
