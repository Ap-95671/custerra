package com.nci.backend.community;

import com.nci.backend.auth.CurrentAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/community")
public class CommunityController {
    private final CurrentAccount account;
    private final CommunityService community;

    public CommunityController(CurrentAccount account, CommunityService community) {
        this.account = account;
        this.community = community;
    }

    record AbuseReport(@NotNull CommunityService.Abuse reason) {}

    @GetMapping("/capabilities")
    Map<String,Boolean> capabilities() { return Map.of("moderator",community.moderator(account.id())); }

    @GetMapping("/observations")
    List<CommunityService.PublicObservation> observations(@RequestParam(defaultValue="0") int page,@RequestParam(required=false) CommunityService.Category category) {
        account.id();
        return community.observations(page,category);
    }

    @GetMapping("/reports")
    List<CommunityService.Report> reports(@RequestParam(defaultValue="0") int page) {
        return community.mine(account.id(),page);
    }

    @PostMapping("/reports")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> create(@Valid @RequestBody CommunityService.Observation observation) {
        return Map.of("id",community.submit(account.id(),observation));
    }

    @PutMapping("/reports/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(@PathVariable UUID id, @Valid @RequestBody CommunityService.Observation observation) {
        community.edit(account.id(),id,observation);
    }

    @DeleteMapping("/reports/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdraw(@PathVariable UUID id) { community.withdraw(account.id(),id); }

    @PostMapping("/reports/{id}/flags")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void flag(@PathVariable UUID id, @Valid @RequestBody AbuseReport request) { community.flag(account.id(),id,request.reason()); }

    @GetMapping(value="/reports/{id}/image",produces="image/png")
    ResponseEntity<byte[]> image(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_PNG)
                .body(community.image(account.id(),id));
    }

    @GetMapping("/reports/{id}/history")
    List<CommunityService.Action> history(@PathVariable UUID id) {
        return community.history(account.id(),id,false);
    }

    @GetMapping("/moderation")
    List<CommunityService.Report> queue(@RequestParam(defaultValue="0") int page) {
        return community.queue(account.id(),page);
    }

    @GetMapping("/moderation/workload")
    ResponseEntity<CommunityService.Workload> workload() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(community.workload(account.id()));
    }

    @PostMapping("/moderation/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resolve(@PathVariable UUID id, @Valid @RequestBody CommunityService.Resolution resolution) {
        community.resolve(account.id(),id,resolution);
    }

    @GetMapping("/moderation/{id}/history")
    List<CommunityService.Action> reviewHistory(@PathVariable UUID id) {
        return community.history(account.id(),id,true);
    }

    @GetMapping("/moderation/{id}/flags")
    List<CommunityService.Flag> flags(@PathVariable UUID id) {
        return community.flags(account.id(),id);
    }
}
