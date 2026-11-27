package com.nci.backend.b2b;

import com.nci.backend.route.dto.RouteRiskRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Synthetic API fixtures. This controller has no provider, operational database or notification dependency. */
@RestController
@RequestMapping("/api/v1/sandbox")
class SandboxController {
    record Sample(String id, double latitude, double longitude, String hazardType, String observedAt, boolean synthetic) {}
    record Location(double latitude, double longitude, double radiusKm, int days) {}

    @GetMapping("/hazards/nearby")
    BusinessController.Envelope<?> nearby(@RequestParam @DecimalMin("-90") @DecimalMax("90") double latitude,
        @RequestParam @DecimalMin("-180") @DecimalMax("180") double longitude,
        @RequestParam(defaultValue="100") @DecimalMin("1") @DecimalMax("1000") double radiusKm,
        @RequestParam(defaultValue="7") @Min(1) @Max(30) int days) {
        validate(latitude,longitude,radiusKm);
        return fixture(Map.of("query",new Location(latitude,longitude,radiusKm,days),"items",List.of(sample(latitude,longitude))));
    }

    @GetMapping("/risk/location")
    BusinessController.Envelope<?> location(@RequestParam @DecimalMin("-90") @DecimalMax("90") double latitude,
        @RequestParam @DecimalMin("-180") @DecimalMax("180") double longitude,
        @RequestParam(defaultValue="100") @DecimalMin("1") @DecimalMax("1000") double radiusKm,
        @RequestParam(defaultValue="7") @Min(1) @Max(30) int days) {
        validate(latitude,longitude,radiusKm);
        return fixture(Map.of("query",new Location(latitude,longitude,radiusKm,days),"overallRisk","UNKNOWN",
            "evidence",List.of(sample(latitude,longitude))));
    }

    @PostMapping("/risk/route")
    BusinessController.Envelope<?> route(@Valid @RequestBody RouteRiskRequest input) {
        var start=input.points().getFirst();
        return fixture(Map.of("segments",input.points().size()-1,"overallRisk","UNKNOWN","matches",
            List.of(Map.of("segmentIndex",0,"distanceKm",0,"event",sample(start.latitude(),start.longitude())))));
    }

    private static void validate(double latitude,double longitude,double radius) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude) || !Double.isFinite(radius))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }

    private static Sample sample(double latitude,double longitude) {
        return new Sample("fixture-earthquake-001",latitude,longitude,"EARTHQUAKE","2025-01-01T00:00:00Z",true);
    }

    private static <T> BusinessController.Envelope<T> fixture(T data) {
        return new BusinessController.Envelope<>("v1","sandbox-fixtures-v1","SYNTHETIC_FIXTURE","SYNTHETIC","UNKNOWN",
            List.of("Synthetic integration data. Coordinates reflect the request for testing only."),data);
    }
}
