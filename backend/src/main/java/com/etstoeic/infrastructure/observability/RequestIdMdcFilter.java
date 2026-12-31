package com.etstoeic.infrastructure.observability;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Propagates or generates a sanitized X-Request-Id for every HTTP request, binds it to SLF4J MDC
 * (automatically included in Spring Boot 3.4 structured JSON logs on prod), and logs slow/error API calls.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdMdcFilter extends OncePerRequestFilter {
    private static final Logger log = LoggerFactory.getLogger(RequestIdMdcFilter.class);
    public static final String HEADER_NAME = "X-Request-Id";
    public static final String MDC_KEY = "requestId";
    private static final Pattern SAFE_ID_PATTERN = Pattern.compile("^[A-Za-z0-9._-]{4,64}$");
    private static final long SLOW_REQUEST_THRESHOLD_MS = 1_500L;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String requestId = resolveRequestId(request.getHeader(HEADER_NAME));
        MDC.put(MDC_KEY, requestId);
        response.setHeader(HEADER_NAME, requestId);

        long startNanos = System.nanoTime();
        try {
            filterChain.doFilter(request, response);
        } finally {
            String path = request.getRequestURI();
            if (path != null && path.startsWith("/api/") && !"/api/v1/health".equals(path)) {
                long latencyMs = (System.nanoTime() - startNanos) / 1_000_000L;
                int status = response.getStatus();
                if (status >= 500) {
                    log.error("HTTP {} {} -> {} ({}ms)", request.getMethod(), path, status, latencyMs);
                } else if (status >= 400 || latencyMs >= SLOW_REQUEST_THRESHOLD_MS) {
                    log.warn("HTTP {} {} -> {} ({}ms)", request.getMethod(), path, status, latencyMs);
                }
            }
            MDC.remove(MDC_KEY);
        }
    }

    static String resolveRequestId(String incoming) {
        if (incoming != null) {
            String trimmed = incoming.trim();
            if (SAFE_ID_PATTERN.matcher(trimmed).matches()) {
                return trimmed;
            }
        }
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }
}
