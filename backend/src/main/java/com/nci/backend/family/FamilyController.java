package com.nci.backend.family;

import com.nci.backend.auth.CurrentAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/family")
public class FamilyController {
    private final CurrentAccount account;
    private final FamilyService family;

    public FamilyController(CurrentAccount account, FamilyService family) {
        this.account = account;
        this.family = family;
    }

    record Invitation(@NotNull @Pattern(regexp="[A-Za-z0-9_]{3,40}") String username) {}
    record ContactDecision(@NotNull FamilyService.Decision decision) {}

    @GetMapping("/contacts")
    List<FamilyService.Contact> contacts() { return family.contacts(account.id()); }

    @PostMapping("/contacts")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> invite(@Valid @RequestBody Invitation invitation) {
        return Map.of("id",family.invite(account.id(),invitation.username()));
    }

    @PatchMapping("/contacts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decide(@PathVariable UUID id, @Valid @RequestBody ContactDecision decision) {
        family.decide(account.id(),id,decision.decision());
    }

    @GetMapping("/contacts/{id}/history")
    List<FamilyService.Activity> history(@PathVariable UUID id) { return family.history(account.id(),id); }

    @GetMapping("/shares")
    List<FamilyService.Share> shares() { return family.shares(account.id()); }

    // A read of private content creates an access record and requires CSRF.
    @PostMapping("/shares/{id}/open")
    FamilyService.Content open(@PathVariable UUID id) { return family.read(account.id(),id); }

    @PostMapping("/shares")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> share(@RequestBody FamilyService.Sharing request) {
        return Map.of("id",family.share(account.id(),request));
    }

    @PostMapping("/shares/{id}/acknowledge")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void acknowledge(@PathVariable UUID id) { family.acknowledge(account.id(),id); }

    @DeleteMapping("/shares/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void stop(@PathVariable UUID id) { family.stop(account.id(),id); }
}
