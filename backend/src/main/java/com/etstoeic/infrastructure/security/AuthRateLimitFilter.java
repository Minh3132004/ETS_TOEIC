package com.etstoeic.infrastructure.security;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;

/**
 * Lightweight bounded in-memory sliding-window rate limiter for authentication endpoints.
 * Protects login, registration, and password-reset OTP endpoints from brute force without Redis.
 */
@Component
public class AuthRateLimitFilter extends OncePerRequestFilter {
    private record LimitRule(int maxRequests, long windowMillis) {}

    private static final Map<String, LimitRule> RULES = Map.of(
            "/api/v1/auth/login", new LimitRule(15, Duration.ofMinutes(5).toMillis()),
            "/api/v1/auth/register", new LimitRule(8, Duration.ofMinutes(15).toMillis()),
            "/api/v1/auth/refresh", new LimitRule(60, Duration.ofMinutes(5).toMillis()),
            "/api/v1/auth/forgot-password", new LimitRule(5, Duration.ofMinutes(15).toMillis()),
            "/api/v1/auth/reset-password", new LimitRule(12, Duration.ofMinutes(15).toMillis())
    );

    private final Cache<String, Deque<Long>> buckets = Caffeine.newBuilder()
            .maximumSize(10_000)
            .expireAfterAccess(Duration.ofMinutes(20))
            .build();

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        LimitRule rule = RULES.get(path);
        if (rule == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = extractClientIp(request);
        String bucketKey = path + "|" + clientIp;
        long now = System.currentTimeMillis();
        long retryAfterSeconds = tryConsume(bucketKey, rule, now);

        if (retryAfterSeconds > 0) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
            response.getWriter().write(
                    "{\"success\":false,\"message\":\"Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.\"}"
            );
            return;
        }

        filterChain.doFilter(request, response);
    }

    /**
     * @return 0 if request is allowed, or seconds until the oldest event expires if rate-limited.
     */
    long tryConsume(String key, int maxRequests, long windowMillis, long nowMillis) {
        return tryConsume(key, new LimitRule(maxRequests, windowMillis), nowMillis);
    }

    private long tryConsume(String key, LimitRule rule, long nowMillis) {
        Deque<Long> timestamps = buckets.get(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            long cutoff = nowMillis - rule.windowMillis();
            while (!timestamps.isEmpty() && timestamps.peekFirst() <= cutoff) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= rule.maxRequests()) {
                long oldest = timestamps.peekFirst() != null ? timestamps.peekFirst() : nowMillis;
                long waitMs = Math.max(1_000L, (oldest + rule.windowMillis()) - nowMillis);
                return (waitMs + 999L) / 1_000L;
            }
            timestamps.addLast(nowMillis);
            return 0L;
        }
    }

    /**
     * Prefers X-Real-IP (overwritten unconditionally by edge Caddy from remote_host so clients cannot spoof it),
     * falling back to the first hop of X-Forwarded-For and finally request.getRemoteAddr().
     */
    static String extractClientIp(HttpServletRequest request) {
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            int comma = xff.indexOf(',');
            String first = (comma >= 0 ? xff.substring(0, comma) : xff).trim();
            if (!first.isEmpty()) {
                return first;
            }
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
