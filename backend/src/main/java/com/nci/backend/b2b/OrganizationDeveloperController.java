package com.nci.backend.b2b;

import com.nci.backend.auth.CurrentAccount;
import com.nci.backend.b2b.ApiClientService.Environment;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/organizations/{tenant}/developer")
public class OrganizationDeveloperController {
    private final ApiClientService clients;
    private final CurrentAccount account;

    public OrganizationDeveloperController(ApiClientService clients, CurrentAccount account) {
        this.clients = clients;
        this.account = account;
    }

    @GetMapping("/clients")
    ResponseEntity<List<ApiClientService.Client>> list(@PathVariable UUID tenant, @RequestParam(defaultValue="LIVE") Environment environment) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.listForWorkspace(account.id(),tenant,environment));
    }

    @PostMapping("/clients")
    ResponseEntity<ApiClientService.Issued> create(@PathVariable UUID tenant, @RequestParam(defaultValue="LIVE") Environment environment,
                                                  @Valid @RequestBody DeveloperController.Create input) {
        var issued = clients.createForWorkspace(account.id(),tenant,input.name().strip(),input.scopes(),environment);
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(issued);
    }

    @PostMapping("/clients/{id}/rotate")
    ResponseEntity<ApiClientService.Issued> rotate(@PathVariable UUID tenant, @PathVariable UUID id,
                                                  @RequestParam(defaultValue="LIVE") Environment environment) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.rotateForWorkspace(account.id(),tenant,id,environment));
    }

    @DeleteMapping("/clients/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@PathVariable UUID tenant, @PathVariable UUID id, @RequestParam(defaultValue="LIVE") Environment environment) {
        clients.revokeForWorkspace(account.id(),tenant,id,environment);
    }

    @GetMapping("/usage")
    ResponseEntity<ApiClientService.Usage> usage(@PathVariable UUID tenant,@RequestParam(defaultValue="LIVE") Environment environment) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.usageForWorkspace(account.id(),tenant,environment));
    }

    @GetMapping("/history")
    ResponseEntity<List<ApiClientService.RequestUsage>> history(@PathVariable UUID tenant,@RequestParam(defaultValue="LIVE") Environment environment) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.history(account.id(),tenant,environment));
    }
}
