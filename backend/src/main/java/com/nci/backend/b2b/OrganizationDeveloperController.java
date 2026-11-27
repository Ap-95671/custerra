package com.nci.backend.b2b;

import com.nci.backend.auth.CurrentAccount;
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
    ResponseEntity<List<ApiClientService.Client>> list(@PathVariable UUID tenant) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.listForWorkspace(account.id(),tenant));
    }

    @PostMapping("/clients")
    ResponseEntity<ApiClientService.Issued> create(@PathVariable UUID tenant, @Valid @RequestBody DeveloperController.Create input) {
        var issued = clients.createForWorkspace(account.id(),tenant,input.name().strip(),input.scopes());
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(issued);
    }

    @PostMapping("/clients/{id}/rotate")
    ResponseEntity<ApiClientService.Issued> rotate(@PathVariable UUID tenant, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.rotateForWorkspace(account.id(),tenant,id));
    }

    @DeleteMapping("/clients/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@PathVariable UUID tenant, @PathVariable UUID id) { clients.revokeForWorkspace(account.id(),tenant,id); }

    @GetMapping("/usage")
    ResponseEntity<ApiClientService.Usage> usage(@PathVariable UUID tenant) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(clients.usageForWorkspace(account.id(),tenant));
    }
}
