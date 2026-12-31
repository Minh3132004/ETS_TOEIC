package com.etstoeic.infrastructure.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Manages the HttpOnly refresh-token cookie scoped exclusively to /api/v1/auth.
 * Browser JavaScript cannot read this cookie, mitigating XSS token theft.
 */
@Component
public class RefreshCookieHelper {
    public static final String COOKIE_NAME = "ets_toeic_refresh";
    public static final String COOKIE_PATH = "/api/v1/auth";

    private final boolean secure;
    private final String sameSite;
    private final long refreshExpirationMs;

    public RefreshCookieHelper(
            @Value("${app.jwt.cookie-secure:false}") boolean secure,
            @Value("${app.jwt.cookie-same-site:Lax}") String sameSite,
            @Value("${app.jwt.refresh-expiration-ms:2592000000}") long refreshExpirationMs
    ) {
        this.secure = secure;
        this.sameSite = sameSite;
        this.refreshExpirationMs = refreshExpirationMs;
    }

    public ResponseCookie buildRefreshCookie(String rawToken) {
        return ResponseCookie.from(COOKIE_NAME, rawToken)
                .httpOnly(true)
                .secure(secure)
                .sameSite(sameSite)
                .path(COOKIE_PATH)
                .maxAge(Duration.ofMillis(refreshExpirationMs))
                .build();
    }

    public ResponseCookie buildClearCookie() {
        return ResponseCookie.from(COOKIE_NAME, "")
                .httpOnly(true)
                .secure(secure)
                .sameSite(sameSite)
                .path(COOKIE_PATH)
                .maxAge(Duration.ZERO)
                .build();
    }

    public void writeRefreshCookie(HttpServletResponse response, String rawToken) {
        response.addHeader(HttpHeaders.SET_COOKIE, buildRefreshCookie(rawToken).toString());
    }

    public void clearRefreshCookie(HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE, buildClearCookie().toString());
    }
}
