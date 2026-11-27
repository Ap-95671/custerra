package com.nci.backend.family;

import com.nci.backend.auth.CurrentAccount;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/family/automatic")
class FamilyNoticeController {
    record Preference(@NotNull Boolean receive, @NotNull Boolean push) {}
    record GrantRequest(@NotNull UUID contactId, @NotNull UUID journeyId, int minutes) {}

    private final CurrentAccount account;
    private final FamilyNoticeService service;

    FamilyNoticeController(CurrentAccount account, FamilyNoticeService service) {
        this.account = account;
        this.service = service;
    }

    @ModelAttribute
    void privateResponse(HttpServletResponse response) { response.setHeader("Cache-Control", "no-store"); }

    @GetMapping
    FamilyNoticeService.Overview overview() { return service.overview(account.id()); }

    @PutMapping("/preferences/{contact}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void prefer(@PathVariable UUID contact, @Valid @RequestBody Preference input) {
        service.prefer(account.id(), contact, input.receive(), input.push());
    }

    @PostMapping("/grants")
    @ResponseStatus(HttpStatus.CREATED)
    FamilyNoticeService.Grant grant(@Valid @RequestBody GrantRequest input) {
        return service.grant(account.id(), input.contactId(), input.journeyId(), input.minutes());
    }

    @DeleteMapping("/grants/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void stop(@PathVariable UUID id) { service.stop(account.id(), id); }

    @PostMapping("/inbox/{id}/acknowledge")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void acknowledge(@PathVariable UUID id) { service.acknowledge(account.id(), id); }

    @GetMapping("/inbox/{id}/delivery")
    List<FamilyNoticeService.Delivery> delivery(@PathVariable UUID id) {
        return service.history(account.id(), id);
    }
}
