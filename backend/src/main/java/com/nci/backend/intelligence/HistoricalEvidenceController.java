package com.nci.backend.intelligence;

import java.time.LocalDate;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/history/events")
public class HistoricalEvidenceController {
    private final HistoricalEvidence history;

    public HistoricalEvidenceController(HistoricalEvidence history) { this.history = history; }

    @GetMapping
    public ResponseEntity<HistoricalEvidence.Window> events(@RequestParam LocalDate from, @RequestParam LocalDate through) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(history.query(from, through));
    }
}
