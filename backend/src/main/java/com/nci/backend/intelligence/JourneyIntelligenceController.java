package com.nci.backend.intelligence;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/journeys/{id}/areas")
public class JourneyIntelligenceController {
    private final JourneyAreaService assessments;

    public JourneyIntelligenceController(JourneyAreaService assessments) {
        this.assessments=assessments;
    }

    @GetMapping
    public ResponseEntity<JourneyAreaService.SavedAreas> get(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(assessments.get(id));
    }

    @PostMapping
    public ResponseEntity<JourneyAreaService.SavedAreas> check(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(assessments.manual(id));
    }

    @GetMapping("/history")
    public ResponseEntity<List<JourneyAreaService.Revision>> history(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(assessments.history(id));
    }
}
