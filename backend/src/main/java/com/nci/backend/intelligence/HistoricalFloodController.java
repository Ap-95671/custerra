package com.nci.backend.intelligence;

import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/v1/intelligence/historical-floods")
public class HistoricalFloodController {
    private final HistoricalFloods floods;
    private final ObjectMapper json;
    private final AirportExposure airports;

    public HistoricalFloodController(HistoricalFloods floods,ObjectMapper json,AirportExposure airports) {
        this.floods = floods;
        this.json = json;
        this.airports = airports;
    }

    @GetMapping
    public List<HistoricalFloods.Scene> scenes() {
        return floods.list();
    }

    @GetMapping("/{id}")
    public HistoricalFloods.SceneDetail scene(@PathVariable int id) {
        return floods.detail(id,json);
    }

    @GetMapping("/{id}/exposure")
    public HistoricalFloods.Exposure exposure(@PathVariable int id) {
        return floods.exposure(id);
    }

    @GetMapping("/{id}/infrastructure")
    public AirportExposure.Report infrastructure(@PathVariable int id) {
        return floods.infrastructure(id,airports);
    }

    @PostMapping("/{id}/route")
    public ResponseEntity<HistoricalFloods.RouteAssessment> route(@PathVariable int id,@RequestBody List<HistoricalFloods.Waypoint> points) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(floods.route(id,points));
    }
}
