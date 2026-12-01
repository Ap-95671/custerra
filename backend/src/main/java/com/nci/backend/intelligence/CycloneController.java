package com.nci.backend.intelligence;

import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/intelligence/cyclones")
public class CycloneController {
    private final CycloneAdvisories cyclones;

    public CycloneController(CycloneAdvisories cyclones) {
        this.cyclones = cyclones;
    }

    @GetMapping("/active")
    public CycloneAdvisories.Snapshot active() {
        return cyclones.active();
    }

    @GetMapping("/active/{storm}/{revision}")
    public CycloneAdvisories.AdvisoryGeometry currentGeometry(@PathVariable String storm,@PathVariable String revision) {
        return cyclones.currentGeometry(storm,revision);
    }

    @GetMapping("/archive")
    public List<CycloneAdvisories.ArchiveAdvisory> archive() {
        return cyclones.archive();
    }

    @GetMapping("/archive/{storm}/{revision}")
    public CycloneAdvisories.AdvisoryGeometry archived(@PathVariable String storm,@PathVariable String revision) {
        return cyclones.archived(storm,revision);
    }
}
