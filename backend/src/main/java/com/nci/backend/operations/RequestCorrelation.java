package com.nci.backend.operations;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class RequestCorrelation extends OncePerRequestFilter {
    public static final String HEADER = "X-Custerra-Correlation-ID";
    private static final String MDC_KEY = "requestId";
    private static final org.slf4j.Logger LOG = LoggerFactory.getLogger(RequestCorrelation.class);

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith(request.getContextPath()+"/api/v1/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain)
            throws ServletException, IOException {
        var forwarded = request.getHeader(HEADER);
        var id = forwarded!=null && forwarded.matches("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
                ? forwarded : UUID.randomUUID().toString();
        long started = System.nanoTime();
        int status = 500;
        response.setHeader(HEADER,id);
        try (var ignored = MDC.putCloseable(MDC_KEY,id)) {
            chain.doFilter(request,response);
            status = response.getStatus();
        } finally {
            if (status>=500) {
                LOG.warn("api_request_failed requestId={} status={} route={} durationMs={}",id,status,
                        request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE),
                        TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-started));
            }
        }
    }
}
