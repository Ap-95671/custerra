package com.nci.backend.b2b;

import com.nci.backend.auth.CurrentAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class BillingController {
    record Policy(int dailyLimit,int minuteLimit,@NotNull Set<String> operations) {}
    record Subscription(@NotNull @Pattern(regexp="ACTIVE|SUSPENDED|ENDED") String status) {}
    record Period(@NotNull LocalDate start,@NotNull LocalDate end) {}
    private final BillingEntitlements billing;
    private final CurrentAccount account;

    public BillingController(BillingEntitlements billing,CurrentAccount account) {
        this.billing=billing;
        this.account=account;
    }

    @GetMapping("/api/v1/organizations/{tenant}/entitlements")
    ResponseEntity<BillingEntitlements.Overview> overview(@PathVariable UUID tenant,
            @RequestParam(defaultValue="LIVE") ApiClientService.Environment environment) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(billing.overview(account.id(),tenant,environment));
    }

    @PutMapping("/api/internal/billing/plans/{plan}")
    void configure(@PathVariable String plan,@Valid @RequestBody Policy policy) {
        billing.configure(plan,policy.dailyLimit(),policy.minuteLimit(),policy.operations());
    }

    @PutMapping("/api/internal/billing/{id}/subscription/{environment}")
    void change(@PathVariable UUID id,@PathVariable ApiClientService.Environment environment,@Valid @RequestBody Subscription subscription) {
        billing.changeSubscription(id,environment,subscription.status());
    }

    @PostMapping("/api/internal/billing/{id}/invoices/{environment}")
    ResponseEntity<BillingEntitlements.Invoice> draft(@PathVariable UUID id,@PathVariable ApiClientService.Environment environment,
                                                       @Valid @RequestBody Period period) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(billing.draft(id,environment,period.start(),period.end()));
    }
}
