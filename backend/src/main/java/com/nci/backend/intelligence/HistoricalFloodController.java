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

    public HistoricalFloodController(HistoricalFloods floods,ObjectMapper json) {
        this.floods = floods;
        this.json = json;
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

    @PostMapping("/{id}/route")
    public ResponseEntity<HistoricalFloods.RouteAssessment> route(@PathVariable int id,@RequestBody List<HistoricalFloods.Waypoint> points) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(floods.route(id,points));
    }
}
