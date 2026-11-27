package com.nci.backend.auth;

import java.util.List;
import java.util.UUID;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;

final class AccountPrincipal extends User {
    private final UUID accountId;

    AccountPrincipal(AccountRepository.Account account) {
        super(account.username(), account.passwordHash(), List.of(new SimpleGrantedAuthority("ROLE_USER")));
        accountId = account.id();
    }

    UUID accountId() {
        return accountId;
    }
}
