package com.nci.backend.webhook;

import com.nci.backend.auth.CurrentAccount;
import com.nci.backend.webhook.WebhookOutbox.Event;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/organizations/{tenant}/developer/webhooks")
class WebhookController {
    private final CurrentAccount account;
    private final WebhookService webhooks;

    WebhookController(CurrentAccount account, WebhookService webhooks) {
        this.account=account;
        this.webhooks=webhooks;
    }
    record Registration(@NotBlank @Size(max=400) String destination,
                        @NotNull @Size(min=1,max=3) Set<@NotNull Event> subscriptions) {}
    record Subscription(@NotNull @Size(min=1,max=3) Set<@NotNull Event> subscriptions) {}
    record TestEvent(@NotNull UUID requestId) {}

    @GetMapping ResponseEntity<WebhookService.Overview> list(@PathVariable UUID tenant) {
        return privateResponse(HttpStatus.OK,webhooks.list(account.id(),tenant));
    }
    @PostMapping ResponseEntity<WebhookService.Issued> register(@PathVariable UUID tenant,@Valid @RequestBody Registration request) {
        return privateResponse(HttpStatus.CREATED,webhooks.register(account.id(),tenant,request.destination(),request.subscriptions()));
    }
    @PostMapping("/{id}/challenge") ResponseEntity<WebhookService.Challenge> renew(@PathVariable UUID tenant,@PathVariable UUID id) {
        return privateResponse(HttpStatus.OK,webhooks.renew(account.id(),tenant,id));
    }
    @PostMapping("/{id}/verify") ResponseEntity<WebhookService.Verification> verify(@PathVariable UUID tenant,@PathVariable UUID id) {
        return privateResponse(HttpStatus.OK,webhooks.verify(account.id(),tenant,id));
    }
    @PatchMapping("/{id}/subscriptions") ResponseEntity<WebhookService.Endpoint> subscribe(@PathVariable UUID tenant,@PathVariable UUID id,
                                                                                        @Valid @RequestBody Subscription request) {
        return privateResponse(HttpStatus.OK,webhooks.subscribe(account.id(),tenant,id,request.subscriptions()));
    }
    @PostMapping("/{id}/rotate") ResponseEntity<WebhookService.Rotation> rotate(@PathVariable UUID tenant,@PathVariable UUID id) {
        return privateResponse(HttpStatus.OK,webhooks.rotate(account.id(),tenant,id));
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@PathVariable UUID tenant,@PathVariable UUID id) { webhooks.revoke(account.id(),tenant,id); }

    @PostMapping("/{id}/test") ResponseEntity<WebhookService.Queued> test(@PathVariable UUID tenant,@PathVariable UUID id,
                                                                        @Valid @RequestBody TestEvent request) {
        return privateResponse(HttpStatus.ACCEPTED,webhooks.enqueueTest(account.id(),tenant,id,request.requestId()));
    }
    @GetMapping("/{id}/deliveries") ResponseEntity<List<WebhookService.Delivery>> history(@PathVariable UUID tenant,@PathVariable UUID id) {
        return privateResponse(HttpStatus.OK,webhooks.history(account.id(),tenant,id));
    }
    @GetMapping("/{id}/deliveries/{delivery}/attempts") ResponseEntity<List<WebhookService.Attempt>> attempts(
        @PathVariable UUID tenant,@PathVariable UUID id,@PathVariable UUID delivery) {
        return privateResponse(HttpStatus.OK,webhooks.attempts(account.id(),tenant,id,delivery));
    }
    @PostMapping("/{id}/deliveries/{delivery}/replay") @ResponseStatus(HttpStatus.NO_CONTENT)
    void replay(@PathVariable UUID tenant,@PathVariable UUID id,@PathVariable UUID delivery) { webhooks.replay(account.id(),tenant,id,delivery); }

    private static <T> ResponseEntity<T> privateResponse(HttpStatus status,T body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }
}
