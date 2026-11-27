package com.nci.backend.intelligence;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/intelligence/cascades")
public class CascadeController {
    public record Request(@NotBlank @Pattern(regexp="NWS|EONET|SACHET") String source,
                          @NotBlank @Size(max=500) String id) {}
    private final CascadeAnalysis analysis;
    public CascadeController(CascadeAnalysis analysis) { this.analysis = analysis; }

    @PostMapping
    public ResponseEntity<CascadeAnalysis.Result> analyze(@Valid @RequestBody Request request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(analysis.assess(request.source(),request.id()));
    }
}
