package com.nci.backend.auth;

import java.io.IOException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

final class NativeBearerAuthentication extends OncePerRequestFilter {
    private final NativeSessions sessions;
    private final SecurityErrors errors;

    NativeBearerAuthentication(NativeSessions sessions,SecurityErrors errors) {
        this.sessions=sessions;
        this.errors=errors;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        var path=request.getRequestURI().substring(request.getContextPath().length());
        var authorization=request.getHeader("Authorization");
        return !path.startsWith("/api/v1/") || authorization==null || !authorization.startsWith("Bearer cma_");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain)
            throws ServletException,IOException {
        var account=sessions.authenticate(request.getHeader("Authorization").substring(7));
        if (account.isEmpty()) {
            errors.write(request,response,401,"The device session has expired.");
            return;
        }
        var previous=SecurityContextHolder.getContext();
        var context=SecurityContextHolder.createEmptyContext();
        var principal=account.get();
        principal.eraseCredentials();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal,null,principal.getAuthorities()));
        request.setAttribute(NativeSessions.AUTHENTICATED_ATTRIBUTE,true);
        SecurityContextHolder.setContext(context);
        try {
            chain.doFilter(request,response);
        } finally {
            SecurityContextHolder.setContext(previous);
        }
    }
}
