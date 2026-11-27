package com.nci.backend.organization;

import com.nci.backend.auth.CurrentAccount;
import com.nci.backend.intelligence.IntelligenceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/organizations")
public class OrganizationController {
    private final CurrentAccount current;
    private final OrganizationService organizations;
    private final IntelligenceService intelligence;

    public OrganizationController(CurrentAccount current, OrganizationService organizations, IntelligenceService intelligence) {
        this.current = current;
        this.organizations = organizations;
        this.intelligence = intelligence;
    }

    record Name(@NotBlank @Size(max=100) String name) {}
    record Invitation(@NotNull @Pattern(regexp="[a-zA-Z0-9_]{3,40}") String username, @NotNull OrganizationService.Role role) {}
    record Response(@NotNull OrganizationService.Decision decision) {}
    record Membership(@NotNull OrganizationService.Role role) {}
    record Transfer(@NotNull UUID memberId) {}
    record Coordinates(@NotBlank @Size(max=100) String name, @NotNull @Min(-90) @Max(90) Double latitude,
                       @NotNull @Min(-180) @Max(180) Double longitude, @NotNull @Min(1) @Max(1000) Double radiusKm) {}

    @GetMapping
    List<OrganizationService.Org> list() { return organizations.list(current.id()); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    OrganizationService.Org create(@Valid @RequestBody Name data) {
        return organizations.create(current.id(), validName(data.name()));
    }

    @GetMapping("/{tenant}")
    OrganizationService.Overview overview(@PathVariable UUID tenant) { return organizations.overview(current.id(),tenant); }

    @PatchMapping("/{tenant}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void rename(@PathVariable UUID tenant, @Valid @RequestBody Name data) {
        organizations.rename(current.id(),tenant,validName(data.name()));
    }

    @PostMapping("/{tenant}/delete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID tenant, @Valid @RequestBody Name data) { organizations.delete(current.id(),tenant,data.name()); }

    @GetMapping("/invitations")
    List<OrganizationService.Invitation> received() { return organizations.received(current.id()); }

    @PostMapping("/{tenant}/invitations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void invite(@PathVariable UUID tenant, @Valid @RequestBody Invitation invitation) {
        organizations.invite(current.id(),tenant,invitation.username(),invitation.role());
    }

    @PatchMapping("/invitations/{invitation}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void respond(@PathVariable UUID invitation, @Valid @RequestBody Response response) {
        organizations.respond(current.id(),invitation,response.decision());
    }

    @DeleteMapping("/{tenant}/invitations/{invitation}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancel(@PathVariable UUID tenant, @PathVariable UUID invitation) {
        organizations.cancel(current.id(),tenant,invitation);
    }

    @PatchMapping("/{tenant}/members/{member}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeMember(@PathVariable UUID tenant, @PathVariable UUID member, @Valid @RequestBody Membership membership) {
        organizations.changeMember(current.id(),tenant,member,membership.role());
    }

    @DeleteMapping("/{tenant}/members/{member}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeMember(@PathVariable UUID tenant, @PathVariable UUID member) { organizations.changeMember(current.id(),tenant,member,null); }

    @PostMapping("/{tenant}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leave(@PathVariable UUID tenant) { organizations.leave(current.id(),tenant); }

    @PostMapping("/{tenant}/transfer")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void transfer(@PathVariable UUID tenant, @Valid @RequestBody Transfer transfer) {
        organizations.transfer(current.id(),tenant,transfer.memberId());
    }

    @PostMapping("/{tenant}/assets")
    @ResponseStatus(HttpStatus.CREATED)
    OrganizationService.Asset addAsset(@PathVariable UUID tenant, @Valid @RequestBody Coordinates data) {
        return organizations.saveAsset(current.id(),tenant,null,data.name(),data.latitude(),data.longitude(),data.radiusKm());
    }

    @PutMapping("/{tenant}/assets/{asset}")
    OrganizationService.Asset editAsset(@PathVariable UUID tenant, @PathVariable UUID asset, @Valid @RequestBody Coordinates data) {
        return organizations.saveAsset(current.id(),tenant,asset,data.name(),data.latitude(),data.longitude(),data.radiusKm());
    }

    @DeleteMapping("/{tenant}/assets/{asset}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeAsset(@PathVariable UUID tenant, @PathVariable UUID asset) { organizations.removeAsset(current.id(),tenant,asset); }

    @GetMapping("/{tenant}/assets/{asset}/evidence")
    IntelligenceService.Response evidence(@PathVariable UUID tenant, @PathVariable UUID asset) {
        var actor = current.id();
        var ownedAsset = organizations.checkedAsset(actor,tenant,asset);
        var evidence = intelligence.nearby(ownedAsset.latitude(),ownedAsset.longitude(),ownedAsset.radiusKm(),7);
        // Recheck membership and the asset after provider I/O, outside the database transaction.
        if (!ownedAsset.equals(organizations.checkedAsset(actor,tenant,asset))) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return evidence;
    }

    @GetMapping("/{tenant}/audit")
    List<OrganizationService.Audit> audit(@PathVariable UUID tenant) { return organizations.activity(current.id(),tenant); }

    @GetMapping("/{tenant}/export")
    OrganizationService.Export export(@PathVariable UUID tenant) { return organizations.export(current.id(),tenant); }

    private static String validName(String name) {
        if (name.strip().length()<3) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return name.strip();
    }
}
