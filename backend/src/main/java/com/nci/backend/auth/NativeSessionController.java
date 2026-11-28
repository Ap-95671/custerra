package com.nci.backend.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping(NativeSessions.BASE)
public class NativeSessionController {
    record Login(@NotBlank @Pattern(regexp="[a-zA-Z0-9_]{3,40}") String username,@NotBlank @Size(max=72) String password) {
        @Override public String toString() { return "Login[redacted]"; }
    }
    record Refresh(@NotBlank @Size(max=80) String refreshToken) {
        @Override public String toString() { return "Refresh[redacted]"; }
    }
    private final NativeSessions sessions;
    public NativeSessionController(NativeSessions sessions) { this.sessions=sessions; }

    @PostMapping(value="/session",consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<NativeSessions.Tokens> login(@Valid @RequestBody Login login) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(sessions.login(login.username(),login.password()));
    }

    @PostMapping(value="/refresh",consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<NativeSessions.Tokens> refresh(@Valid @RequestBody Refresh refresh) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(sessions.refresh(refresh.refreshToken()));
    }

    @PostMapping(value="/revoke",consumes=MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@Valid @RequestBody Refresh refresh) { sessions.revoke(refresh.refreshToken()); }
}
