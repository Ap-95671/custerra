package com.nci.backend.organization;

import com.nci.backend.auth.CurrentAccount;
import com.nci.backend.hazard.model.HazardType;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/organizations/{tenant}/asset-reports")
class OrganizationReportController {
    record Settings(@NotNull Integer cadenceHours, @NotNull @Size(max=11) Set<@NotNull HazardType> hazardTypes) {}

    private final CurrentAccount current;
    private final OrganizationReportService reports;

    OrganizationReportController(CurrentAccount current, OrganizationReportService reports) {
        this.current = current;
        this.reports = reports;
    }

    @ModelAttribute
    void privateResponse(HttpServletResponse response) { response.setHeader("Cache-Control", "no-store"); }

    @GetMapping
    OrganizationReportService.Overview overview(@PathVariable UUID tenant) { return reports.overview(current.id(),tenant); }

    @PutMapping("/schedule")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void configure(@PathVariable UUID tenant,@Valid @RequestBody Settings input) {
        reports.configure(current.id(),tenant,input.cadenceHours(),input.hazardTypes());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    Map<String,UUID> request(@PathVariable UUID tenant) { return Map.of("id",reports.enqueue(current.id(),tenant)); }

    @GetMapping("/{report}")
    OrganizationReportService.Report download(@PathVariable UUID tenant,@PathVariable UUID report) {
        return reports.download(current.id(),tenant,report);
    }
}
