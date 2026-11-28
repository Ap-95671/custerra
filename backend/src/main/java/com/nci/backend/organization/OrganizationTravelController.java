package com.nci.backend.organization;

import com.nci.backend.auth.CurrentAccount;
import com.nci.backend.hazard.model.HazardType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/organizations/{tenant}/travel")
public class OrganizationTravelController {
    record Name(@NotBlank @Size(min=3,max=100) String name) {}
    record Policy(int cadenceHours,@NotNull @Size(max=25) Set<HazardType> hazardTypes,boolean notifyInWorkspace) {}
    record Consent(@NotNull Instant expiresAt) {}
    private final CurrentAccount account;
    private final OrganizationTravel travel;

    public OrganizationTravelController(CurrentAccount account,OrganizationTravel travel) {
        this.account=account;
        this.travel=travel;
    }

    @GetMapping
    ResponseEntity<List<OrganizationTravel.Portfolio>> list(@PathVariable UUID tenant) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(travel.list(account.id(),tenant));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    OrganizationTravel.Portfolio create(@PathVariable UUID tenant,@Valid @RequestBody Name name) {
        return travel.create(account.id(),tenant,name.name());
    }

    @PutMapping("/{portfolio}/policy")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void policy(@PathVariable UUID tenant,@PathVariable UUID portfolio,@Valid @RequestBody Policy policy) {
        travel.configure(account.id(),tenant,portfolio,policy.cadenceHours(),policy.hazardTypes(),policy.notifyInWorkspace());
    }

    @PostMapping("/{portfolio}/assess")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void assess(@PathVariable UUID tenant,@PathVariable UUID portfolio) {
        travel.queue(account.id(),tenant,portfolio);
    }

    @GetMapping("/{portfolio}/shares")
    ResponseEntity<List<OrganizationTravel.Share>> shares(@PathVariable UUID tenant,@PathVariable UUID portfolio) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(travel.shares(account.id(),tenant,portfolio));
    }

    @PutMapping("/{portfolio}/shares/{journey}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void share(@PathVariable UUID tenant,@PathVariable UUID portfolio,@PathVariable UUID journey,@Valid @RequestBody Consent consent) {
        travel.share(account.id(),tenant,portfolio,journey,consent.expiresAt());
    }

    @DeleteMapping("/{portfolio}/shares/{journey}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@PathVariable UUID tenant,@PathVariable UUID portfolio,@PathVariable UUID journey) {
        travel.revoke(account.id(),tenant,portfolio,journey);
    }

    @GetMapping("/{portfolio}/export")
    ResponseEntity<OrganizationTravel.Snapshot> export(@PathVariable UUID tenant,@PathVariable UUID portfolio) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(travel.export(account.id(),tenant,portfolio));
    }
}
