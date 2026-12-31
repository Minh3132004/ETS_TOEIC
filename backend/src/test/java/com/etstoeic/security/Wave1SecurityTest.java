package com.etstoeic.security;

import com.etstoeic.common.AppException;
import com.etstoeic.entity.ExamAttempt;
import com.etstoeic.repository.ExamAttemptRepository;
import com.etstoeic.service.AttemptService;
import com.etstoeic.service.AuthService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.Arrays;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class Wave1SecurityTest {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void rateLimitAllowsWithinWindowAndBlocksOverLimit() {
        AuthRateLimitFilter filter = new AuthRateLimitFilter();
        long t0 = 1_000_000L;
        assertEquals(0L, filter.tryConsume("login|1.2.3.4", 3, 60_000L, t0));
        assertEquals(0L, filter.tryConsume("login|1.2.3.4", 3, 60_000L, t0 + 1_000));
        assertEquals(0L, filter.tryConsume("login|1.2.3.4", 3, 60_000L, t0 + 2_000));

        long retryAfter = filter.tryConsume("login|1.2.3.4", 3, 60_000L, t0 + 3_000);
        assertTrue(retryAfter > 0, "4th request inside window must be rate-limited");

        // After window slides past t0, request should be allowed again
        assertEquals(0L, filter.tryConsume("login|1.2.3.4", 3, 60_000L, t0 + 61_000));
    }

    @Test
    void rateLimitPrefersEdgeXRealIpOverSpoofableXForwardedFor() {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        req.addHeader("X-Forwarded-For", "172.18.0.2, 203.0.113.5");
        req.addHeader("X-Real-IP", "113.161.42.9");
        req.setRemoteAddr("172.18.0.3");
        assertEquals("113.161.42.9", AuthRateLimitFilter.extractClientIp(req));

        MockHttpServletRequest xffOnly = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        xffOnly.addHeader("X-Forwarded-For", "203.0.113.5, 172.18.0.2");
        xffOnly.setRemoteAddr("172.18.0.3");
        assertEquals("203.0.113.5", AuthRateLimitFilter.extractClientIp(xffOnly));
    }

    @Test
    void jwtFilterReturns401OnInvalidBearerToken() throws Exception {
        JwtService jwtService = new JwtService(
                "unit-test-secret-key-at-least-64-characters-long-for-hmac-sha-256-signing",
                3600_000L,
                86400_000L
        );
        JwtAuthFilter filter = new JwtAuthFilter(jwtService);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/attempts/99/submit");
        req.addHeader("Authorization", "Bearer expired.or.invalid.token");
        MockHttpServletResponse res = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(req, res, chain);

        assertEquals(401, res.getStatus());
        assertNull(chain.getRequest(), "Filter chain must not proceed on invalid Bearer token");
    }

    @Test
    void jwtFilterAllowsPublicAuthRefreshEvenWithStaleBearer() throws Exception {
        JwtService jwtService = new JwtService(
                "unit-test-secret-key-at-least-64-characters-long-for-hmac-sha-256-signing",
                3600_000L,
                86400_000L
        );
        JwtAuthFilter filter = new JwtAuthFilter(jwtService);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/refresh");
        req.addHeader("Authorization", "Bearer stale.token.here");
        MockHttpServletResponse res = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(req, res, chain);

        assertEquals(200, res.getStatus());
        assertNotNull(chain.getRequest(), "Auth refresh endpoint must pass through");
    }

    @Test
    void loggedInUserCannotAccessAnotherGuestsAttempt() {
        ExamAttempt guestAttempt = new ExamAttempt();
        guestAttempt.setUserId(null);
        guestAttempt.setGuestToken("guest-owner-token");
        guestAttempt.setTestId(1L);

        ExamAttemptRepository attemptRepo = (ExamAttemptRepository) Proxy.newProxyInstance(
                ExamAttemptRepository.class.getClassLoader(),
                new Class<?>[]{ExamAttemptRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName()) && args != null && args.length == 1 && Long.valueOf(42L).equals(args[0])) {
                        return Optional.of(guestAttempt);
                    }
                    throw new UnsupportedOperationException(method.getName());
                }
        );

        AttemptService service = new AttemptService(
                attemptRepo, null, null, null, null, null, null, null, null, null, null, null, null
        );

        AppException ex = assertThrows(AppException.class,
                () -> service.resumeAttempt(42L, 777L, "different-guest-token"));
        assertEquals(403, ex.getStatus().value());

        AppException exNullGuest = assertThrows(AppException.class,
                () -> service.resumeAttempt(42L, 777L, null));
        assertEquals(403, exNullGuest.getStatus().value());
    }

    @Test
    void authServiceTransactionalAnnotationsProtectOtpAndSmtpPool() throws Exception {
        Method resetMethod = AuthService.class.getMethod("resetPassword", com.etstoeic.dto.AuthDtos.ResetPasswordRequest.class);
        Transactional resetTx = resetMethod.getAnnotation(Transactional.class);
        assertNotNull(resetTx, "resetPassword must be @Transactional");
        assertTrue(Arrays.asList(resetTx.noRollbackFor()).contains(AppException.class),
                "resetPassword must not roll back on AppException so failed OTP attempts persist");

        Method forgotMethod = AuthService.class.getMethod("requestPasswordReset", com.etstoeic.dto.AuthDtos.ForgotPasswordRequest.class);
        assertNull(forgotMethod.getAnnotation(Transactional.class),
                "requestPasswordReset must not wrap SMTP I/O in a DB @Transactional");
    }
}
