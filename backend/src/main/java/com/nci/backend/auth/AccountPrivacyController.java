package com.nci.backend.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

@RestController
@RequestMapping("/api/v1/auth/account")
public class AccountPrivacyController {
    private final CurrentAccount current;
    private final AccountPrivacy privacy;

    public AccountPrivacyController(CurrentAccount current, AccountPrivacy privacy) {
        this.current = current;
        this.privacy = privacy;
    }

    record Confirmation(@NotBlank @Size(max = 72) String password) {
        @Override public String toString() { return "Confirmation[redacted]"; }
    }

    @GetMapping("/export")
    public ResponseEntity<StreamingResponseBody> export() {
        var owner = current.id();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("custerra-account.json").build().toString())
                .body(output -> privacy.export(owner, output));
    }

    @DeleteMapping("/location-history")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearLocationHistory() {
        privacy.clearLocationHistory(current.id());
    }

    @PostMapping("/delete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@Valid @RequestBody Confirmation confirmation, HttpServletRequest request,
                       HttpServletResponse response, Authentication authentication) {
        privacy.delete(current.id(), confirmation.password());
        new SecurityContextLogoutHandler().logout(request, response, authentication);
    }
}
