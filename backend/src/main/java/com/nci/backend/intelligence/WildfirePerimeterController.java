package com.nci.backend.intelligence;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/intelligence/wildfire-perimeters")
public class WildfirePerimeterController {
    private final WildfirePerimeters wildfire;
    private final IntelligenceService intelligence;

    public WildfirePerimeterController(WildfirePerimeters wildfire, IntelligenceService intelligence) {
        this.wildfire = wildfire;
        this.intelligence = intelligence;
    }

    @GetMapping
    public WildfirePerimeters.MapReport map() {
        return wildfire.map();
    }

    @PostMapping("/route")
    public WildfirePerimeters.RouteReport route(@Valid @RequestBody IntelligenceController.RouteRequest route) {
        return wildfire.route(intelligence.points(route.geometry(), route.points()));
    }
}
