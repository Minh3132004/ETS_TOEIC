package com.etstoeic.infrastructure.security;

import com.etstoeic.common.AppException;
import com.etstoeic.entity.ExamAttempt;
import com.etstoeic.entity.RefreshToken;
import com.etstoeic.entity.User;
import com.etstoeic.repository.ExamAttemptRepository;
import com.etstoeic.repository.RefreshTokenRepository;
import com.etstoeic.repository.UserRepository;
import com.etstoeic.service.ActivityService;
import com.etstoeic.service.AttemptService;
import com.etstoeic.service.AuthService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseCookie;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.Arrays;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class AuthSecurityAndRateLimitTest {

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

        Method refreshMethod = AuthService.class.getMethod("refresh", String.class, String.class);
        Transactional refreshTx = refreshMethod.getAnnotation(Transactional.class);
        assertNotNull(refreshTx, "refresh must be @Transactional");
        assertTrue(Arrays.asList(refreshTx.noRollbackFor()).contains(AppException.class),
                "refresh must commit family revocation even when throwing 401 AppException");
    }

    @Test
    void refreshCookieHelperBuildsHardenedHttpOnlyCookie() {
        RefreshCookieHelper prodHelper = new RefreshCookieHelper(true, "Lax", 2_592_000_000L);
        ResponseCookie issued = prodHelper.buildRefreshCookie("opaque-refresh-value");
        String header = issued.toString();
        assertTrue(header.contains("ets_toeic_refresh=opaque-refresh-value"));
        assertTrue(header.contains("HttpOnly"));
        assertTrue(header.contains("Secure"));
        assertTrue(header.contains("SameSite=Lax"));
        assertTrue(header.contains("Path=/api/v1/auth"));
        assertEquals(2_592_000L, issued.getMaxAge().getSeconds());

        ResponseCookie cleared = prodHelper.buildClearCookie();
        assertEquals(0L, cleared.getMaxAge().getSeconds());
        assertTrue(cleared.isHttpOnly());
        assertTrue(cleared.isSecure());
    }

    @Test
    void jwtFilterAllowsLogoutEvenWithExpiredBearerToken() throws Exception {
        JwtService jwtService = new JwtService(
                "unit-test-secret-key-at-least-64-characters-long-for-hmac-sha-256-signing",
                3600_000L,
                86400_000L
        );
        JwtAuthFilter filter = new JwtAuthFilter(jwtService);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/logout");
        req.addHeader("Authorization", "Bearer expired.token.value");
        MockHttpServletResponse res = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(req, res, chain);

        assertEquals(200, res.getStatus());
        assertNotNull(chain.getRequest(), "Logout must pass through even with expired Bearer token");
    }

    @Test
    void refreshTokenRotationGraceWindowAndReuseFamilyRevocation() {
        JwtService jwtService = new JwtService(
                "unit-test-secret-key-at-least-64-characters-long-for-hmac-sha-256-signing",
                3600_000L,
                86400_000L
        );

        User activeUser = new User();
        activeUser.setId(7L);
        activeUser.setEmail("learner@example.com");
        activeUser.setFullName("TOEIC Learner");
        activeUser.setRole("USER");
        activeUser.setEnabled(true);

        Map<String, RefreshToken> store = new ConcurrentHashMap<>();
        AtomicLong idSeq = new AtomicLong(1);

        RefreshTokenRepository refreshRepo = (RefreshTokenRepository) Proxy.newProxyInstance(
                RefreshTokenRepository.class.getClassLoader(),
                new Class<?>[]{RefreshTokenRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "save" -> {
                        RefreshToken t = (RefreshToken) args[0];
                        if (t.getId() == null) t.setId(idSeq.getAndIncrement());
                        store.put(t.getTokenHash(), t);
                        yield t;
                    }
                    case "findByTokenHash" -> Optional.ofNullable(store.get((String) args[0]));
                    case "revokeFamily" -> {
                        String fam = (String) args[0];
                        Instant now = (Instant) args[1];
                        int count = 0;
                        for (RefreshToken t : store.values()) {
                            if (fam.equals(t.getFamilyId()) && t.getRevokedAt() == null) {
                                t.setRevokedAt(now);
                                count++;
                            }
                        }
                        yield count;
                    }
                    case "revokeAllForUser" -> {
                        Long uid = (Long) args[0];
                        Instant now = (Instant) args[1];
                        int count = 0;
                        for (RefreshToken t : store.values()) {
                            if (uid.equals(t.getUserId()) && t.getRevokedAt() == null) {
                                t.setRevokedAt(now);
                                count++;
                            }
                        }
                        yield count;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                }
        );

        UserRepository userRepo = (UserRepository) Proxy.newProxyInstance(
                UserRepository.class.getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName()) && Long.valueOf(7L).equals(args[0])) {
                        return Optional.of(activeUser);
                    }
                    throw new UnsupportedOperationException(method.getName());
                }
        );

        ActivityService noopActivity = new ActivityService(null, null, null) {
            @Override
            public void recordDailyCheckIn(Long userId) {
                // no-op for unit test
            }
        };

        AuthService authService = new AuthService(
                userRepo, null, refreshRepo, null, jwtService, null, null, noopActivity, null, null
        );

        // Seed initial token T1
        String rawT1 = "initial-opaque-refresh-token-value-1";
        RefreshToken t1 = new RefreshToken();
        t1.setId(idSeq.getAndIncrement());
        t1.setUserId(7L);
        t1.setFamilyId("fam-001");
        t1.setTokenHash(AuthService.sha256Hex(rawT1));
        t1.setExpiresAt(Instant.now().plusSeconds(3600));
        store.put(t1.getTokenHash(), t1);

        // 1) Normal rotation T1 -> T2
        AuthService.IssuedSession rotated = authService.refresh(rawT1, null);
        assertNotNull(rotated.response().accessToken());
        assertNotNull(rotated.rawRefreshToken());
        assertNotEquals(rawT1, rotated.rawRefreshToken());
        assertNotNull(t1.getRevokedAt(), "Old token T1 must be marked revoked after rotation");
        assertEquals(AuthService.sha256Hex(rotated.rawRefreshToken()), t1.getReplacedByHash());

        RefreshToken t2 = store.get(AuthService.sha256Hex(rotated.rawRefreshToken()));
        assertNotNull(t2);
        assertNull(t2.getRevokedAt(), "New token T2 must be active");
        assertEquals("fam-001", t2.getFamilyId());

        // 2) Multi-tab grace window: replaying T1 immediately throws RefreshGraceException WITHOUT revoking T2
        assertThrows(AuthService.RefreshGraceException.class, () -> authService.refresh(rawT1, null));
        assertNull(t2.getRevokedAt(), "T2 must stay active during 15s grace window");

        // 3) Replay attack outside grace window revokes the ENTIRE family (including T2)
        t1.setRevokedAt(Instant.now().minusSeconds(60));
        AppException reuseEx = assertThrows(AppException.class, () -> authService.refresh(rawT1, null));
        assertEquals(401, reuseEx.getStatus().value());
        assertNotNull(t2.getRevokedAt(), "Active descendant T2 must be revoked on reuse detection");

        // 4) Logout revokes an active session family immediately
        String rawT3 = "active-logout-token-value-3";
        RefreshToken t3 = new RefreshToken();
        t3.setId(idSeq.getAndIncrement());
        t3.setUserId(7L);
        t3.setFamilyId("fam-002");
        t3.setTokenHash(AuthService.sha256Hex(rawT3));
        t3.setExpiresAt(Instant.now().plusSeconds(3600));
        store.put(t3.getTokenHash(), t3);

        authService.logout(rawT3);
        assertNotNull(t3.getRevokedAt(), "Logout must revoke the refresh token family");
    }
}
