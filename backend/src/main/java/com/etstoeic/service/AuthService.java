package com.etstoeic.service;

import com.etstoeic.infrastructure.storage.MediaStorageService;
import com.etstoeic.infrastructure.mail.EmailService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.AuthDtos.*;
import com.etstoeic.entity.PasswordResetToken;
import com.etstoeic.entity.RefreshToken;
import com.etstoeic.entity.User;
import com.etstoeic.repository.PasswordResetTokenRepository;
import com.etstoeic.repository.RefreshTokenRepository;
import com.etstoeic.repository.UserRepository;
import com.etstoeic.infrastructure.security.JwtService;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int OTP_EXPIRY_MINUTES = 15;
    private static final int OTP_COOLDOWN_SECONDS = 60;
    private static final int OTP_MAX_ATTEMPTS = 5;
    private static final long REFRESH_ROTATION_GRACE_SECONDS = 15;

    public record IssuedSession(AuthResponse response, String rawRefreshToken) {}

    /**
     * Signals that a recently rotated refresh token was presented within the short
     * multi-tab race grace window so the controller returns 401 without revoking or
     * clearing the sibling tab's fresh cookie.
     */
    public static final class RefreshGraceException extends RuntimeException {
        public RefreshGraceException(String message) {
            super(message);
        }
    }

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository resetTokenRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final MediaStorageService mediaStorageService;
    private final EmailService emailService;
    private final ActivityService activityService;
    private final EntityManager entityManager;
    private final TransactionTemplate transactionTemplate;

    public AuthService(
            UserRepository userRepository,
            PasswordResetTokenRepository resetTokenRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            MediaStorageService mediaStorageService,
            EmailService emailService,
            ActivityService activityService,
            EntityManager entityManager,
            TransactionTemplate transactionTemplate
    ) {
        this.userRepository = userRepository;
        this.resetTokenRepository = resetTokenRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.mediaStorageService = mediaStorageService;
        this.emailService = emailService;
        this.activityService = activityService;
        this.entityManager = entityManager;
        this.transactionTemplate = transactionTemplate;
    }

    @Transactional
    public IssuedSession register(RegisterRequest req, String guestToken) {
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw AppException.conflict("Email này đã được đăng ký");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setFullName(req.fullName().trim());
        user.setRole("USER");
        user.setTargetScore(req.targetScore() != null ? req.targetScore() : 750);
        user.setEnabled(true);
        user = userRepository.save(user);
        claimGuestData(user.getId(), guestToken);
        activityService.recordDailyCheckIn(user.getId());
        return issueNewSession(user);
    }

    @Transactional
    public IssuedSession login(LoginRequest req, String guestToken) {
        User user = userRepository.findByEmailIgnoreCase(req.email().trim())
                .orElseThrow(() -> AppException.unauthorized("Email hoặc mật khẩu không đúng"));
        if (!user.isEnabled()) {
            throw AppException.forbidden("Tài khoản đã bị vô hiệu hóa");
        }
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw AppException.unauthorized("Email hoặc mật khẩu không đúng");
        }
        claimGuestData(user.getId(), guestToken);
        activityService.recordDailyCheckIn(user.getId());
        return issueNewSession(user);
    }

    /**
     * Rotates an HttpOnly refresh token backed by Postgres.
     * noRollbackFor guarantees reuse-detection family revocations commit even when 401 is thrown.
     */
    @Transactional(noRollbackFor = { AppException.class, RefreshGraceException.class })
    public IssuedSession refresh(String rawRefreshToken, String guestToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw AppException.unauthorized("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
        }

        String tokenHash = sha256Hex(rawRefreshToken.trim());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> AppException.unauthorized("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại"));

        Instant now = Instant.now();

        if (existing.getRevokedAt() != null) {
            boolean withinGraceWindow = existing.getReplacedByHash() != null
                    && existing.getRevokedAt().isAfter(now.minusSeconds(REFRESH_ROTATION_GRACE_SECONDS));
            if (withinGraceWindow) {
                throw new RefreshGraceException("Phiên đang được làm mới ở tab khác");
            }
            // Replay/reuse of an already rotated or logged-out token: revoke the entire token family immediately
            int revokedCount = refreshTokenRepository.revokeFamily(existing.getFamilyId(), now);
            log.warn("Refresh token reuse detected for userId={} familyId={} (revoked {} active tokens)",
                    existing.getUserId(), existing.getFamilyId(), revokedCount);
            throw AppException.unauthorized("Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại");
        }

        if (existing.getExpiresAt().isBefore(now)) {
            existing.setRevokedAt(now);
            refreshTokenRepository.save(existing);
            throw AppException.unauthorized("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
        }

        User user = userRepository.findById(existing.getUserId())
                .orElseThrow(() -> {
                    refreshTokenRepository.revokeFamily(existing.getFamilyId(), now);
                    return AppException.unauthorized("Tài khoản không tồn tại");
                });
        if (!user.isEnabled()) {
            refreshTokenRepository.revokeFamily(existing.getFamilyId(), now);
            throw AppException.forbidden("Tài khoản đã bị vô hiệu hóa");
        }

        // Rotate refresh token within the same family
        String nextRawToken = generateOpaqueRefreshToken();
        String nextHash = sha256Hex(nextRawToken);

        existing.setRevokedAt(now);
        existing.setReplacedByHash(nextHash);
        refreshTokenRepository.save(existing);

        RefreshToken replacement = new RefreshToken();
        replacement.setUserId(user.getId());
        replacement.setTokenHash(nextHash);
        replacement.setFamilyId(existing.getFamilyId());
        replacement.setExpiresAt(now.plusMillis(jwtService.getRefreshExpirationMs()));
        refreshTokenRepository.save(replacement);

        claimGuestData(user.getId(), guestToken);
        activityService.recordDailyCheckIn(user.getId());

        return new IssuedSession(
                new AuthResponse(jwtService.generateAccessToken(user), toDto(user)),
                nextRawToken
        );
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String tokenHash = sha256Hex(rawRefreshToken.trim());
        refreshTokenRepository.findByTokenHash(tokenHash)
                .ifPresent(token -> refreshTokenRepository.revokeFamily(token.getFamilyId(), Instant.now()));
    }

    @Transactional(readOnly = true)
    public UserDto getProfile(Long userId, String guestToken) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        return toDto(user);
    }

    @Transactional
    public void claimGuestData(Long userId, String guestToken) {
        if (userId == null || guestToken == null || guestToken.isBlank()) {
            return;
        }
        String gt = guestToken.trim();

        entityManager.createNativeQuery("""
                UPDATE exam_attempts
                   SET user_id = :uid, guest_token = NULL
                 WHERE user_id IS NULL AND guest_token = :gt
                """)
                .setParameter("uid", userId)
                .setParameter("gt", gt)
                .executeUpdate();

        entityManager.createNativeQuery("""
                UPDATE user_dictation_progress p
                   SET user_id = :uid, guest_token = NULL
                 WHERE p.user_id IS NULL AND p.guest_token = :gt
                   AND NOT EXISTS (
                       SELECT 1 FROM user_dictation_progress u
                        WHERE u.user_id = :uid AND u.segment_id = p.segment_id AND u.mode = p.mode
                   )
                """)
                .setParameter("uid", userId)
                .setParameter("gt", gt)
                .executeUpdate();

        entityManager.createNativeQuery("""
                UPDATE user_grammar_progress p
                   SET user_id = :uid, guest_token = NULL
                 WHERE p.user_id IS NULL AND p.guest_token = :gt
                   AND NOT EXISTS (
                       SELECT 1 FROM user_grammar_progress u
                        WHERE u.user_id = :uid AND u.lesson_id = p.lesson_id
                   )
                """)
                .setParameter("uid", userId)
                .setParameter("gt", gt)
                .executeUpdate();

        entityManager.createNativeQuery("""
                UPDATE user_topic_vocab_progress p
                   SET user_id = :uid, guest_token = NULL
                 WHERE p.user_id IS NULL AND p.guest_token = :gt
                   AND NOT EXISTS (
                       SELECT 1 FROM user_topic_vocab_progress u
                        WHERE u.user_id = :uid AND u.topic_vocab_id = p.topic_vocab_id
                   )
                """)
                .setParameter("uid", userId)
                .setParameter("gt", gt)
                .executeUpdate();

        entityManager.createNativeQuery("""
                UPDATE user_toeic_grammar_progress p
                   SET user_id = :uid, guest_token = NULL
                 WHERE p.user_id IS NULL AND p.guest_token = :gt
                   AND NOT EXISTS (
                       SELECT 1 FROM user_toeic_grammar_progress u
                        WHERE u.user_id = :uid AND u.item_type = p.item_type AND u.item_key = p.item_key
                   )
                """)
                .setParameter("uid", userId)
                .setParameter("gt", gt)
                .executeUpdate();

        entityManager.createNativeQuery("""
                UPDATE user_notes
                   SET user_id = :uid, guest_token = NULL
                 WHERE user_id IS NULL AND guest_token = :gt
                """)
                .setParameter("uid", userId)
                .setParameter("gt", gt)
                .executeUpdate();
    }

    @Transactional
    public UserDto updateProfile(Long userId, ProfileUpdateRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        user.setFullName(req.fullName().trim());
        user.setTargetScore(req.targetScore());
        return toDto(userRepository.save(user));
    }

    @Transactional
    public UserDto updateAvatar(Long userId, MultipartFile file) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        String oldAvatarUrl = user.getAvatarUrl();
        String url = mediaStorageService.storeAvatar(userId, file);
        user.setAvatarUrl(url);
        User saved = userRepository.save(user);
        if (oldAvatarUrl != null && !oldAvatarUrl.isBlank() && !oldAvatarUrl.equals(url)) {
            scheduleMediaDeleteAfterCommit(oldAvatarUrl);
        }
        return toDto(saved);
    }

    @Transactional
    public UserDto removeAvatar(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        String oldAvatarUrl = user.getAvatarUrl();
        user.setAvatarUrl(null);
        User saved = userRepository.save(user);
        if (oldAvatarUrl != null && !oldAvatarUrl.isBlank()) {
            scheduleMediaDeleteAfterCommit(oldAvatarUrl);
        }
        return toDto(saved);
    }

    private void scheduleMediaDeleteAfterCommit(String mediaUrl) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    mediaStorageService.deleteMedia(mediaUrl);
                }
            });
        } else {
            mediaStorageService.deleteMedia(mediaUrl);
        }
    }

    @Transactional
    public String changePassword(Long userId, ChangePasswordRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        if (!passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw AppException.badRequest("Mật khẩu hiện tại không chính xác");
        }
        if (passwordEncoder.matches(req.newPassword(), user.getPasswordHash())) {
            throw AppException.badRequest("Mật khẩu mới phải khác mật khẩu hiện tại");
        }
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepository.save(user);
        // Revoke all existing sessions on other devices, then mint a fresh token for the current browser
        refreshTokenRepository.revokeAllForUser(userId, Instant.now());
        return persistNewRefreshToken(userId, UUID.randomUUID().toString());
    }

    private record PendingOtpEmail(String email, String fullName, String otp, Long tokenId) {}

    /**
     * Deliberately NOT @Transactional on the outer method so HikariCP DB connections
     * are released immediately after persisting the OTP token, before blocking on SMTP I/O.
     */
    public void requestPasswordReset(ForgotPasswordRequest req) {
        if (!emailService.isConfigured()) {
            throw AppException.serviceUnavailable(
                    "Chức năng gửi email đặt lại mật khẩu chưa được cấu hình SMTP trên máy chủ."
            );
        }

        String email = req.email().trim().toLowerCase();
        PendingOtpEmail pending = transactionTemplate.execute(status -> {
            Optional<User> optUser = userRepository.findByEmailIgnoreCase(email);
            if (optUser.isEmpty() || !optUser.get().isEnabled()) {
                // Silent return to prevent email enumeration
                return null;
            }

            User user = optUser.get();
            Instant now = Instant.now();

            Optional<PasswordResetToken> latest = resetTokenRepository.findTopByUserIdOrderByCreatedAtDesc(user.getId());
            if (latest.isPresent() && latest.get().getCreatedAt().isAfter(now.minusSeconds(OTP_COOLDOWN_SECONDS))) {
                throw AppException.badRequest("Vui lòng chờ 60 giây trước khi yêu cầu gửi lại mã mới");
            }

            // Invalidate previous unused tokens
            List<PasswordResetToken> active = resetTokenRepository.findByUserIdAndUsedAtIsNull(user.getId());
            for (PasswordResetToken old : active) {
                old.setUsedAt(now);
            }
            if (!active.isEmpty()) {
                resetTokenRepository.saveAll(active);
            }

            String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
            PasswordResetToken token = new PasswordResetToken();
            token.setUserId(user.getId());
            token.setCodeHash(sha256Hex(otp));
            token.setExpiresAt(now.plus(OTP_EXPIRY_MINUTES, ChronoUnit.MINUTES));
            token.setAttempts(0);
            PasswordResetToken saved = resetTokenRepository.save(token);
            return new PendingOtpEmail(user.getEmail(), user.getFullName(), otp, saved.getId());
        });

        if (pending == null) {
            return;
        }

        try {
            emailService.sendPasswordResetOtp(pending.email(), pending.fullName(), pending.otp());
        } catch (RuntimeException ex) {
            // Mark undelivered token as used so a failed email cannot leave an active OTP behind
            transactionTemplate.executeWithoutResult(status ->
                    resetTokenRepository.findById(pending.tokenId()).ifPresent(t -> {
                        if (t.getUsedAt() == null) {
                            t.setUsedAt(Instant.now());
                            resetTokenRepository.save(t);
                        }
                    })
            );
            throw ex;
        }
    }

    @Transactional(noRollbackFor = AppException.class)
    public void resetPassword(ResetPasswordRequest req) {
        String email = req.email().trim().toLowerCase();
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> AppException.badRequest("Mã xác nhận không hợp lệ hoặc đã hết hạn"));

        PasswordResetToken token = resetTokenRepository.findTopByUserIdOrderByCreatedAtDesc(user.getId())
                .orElseThrow(() -> AppException.badRequest("Mã xác nhận không hợp lệ hoặc đã hết hạn"));

        Instant now = Instant.now();
        if (token.getUsedAt() != null || token.getExpiresAt().isBefore(now)) {
            throw AppException.badRequest("Mã xác nhận đã hết hạn hoặc đã được sử dụng");
        }
        if (token.getAttempts() >= OTP_MAX_ATTEMPTS) {
            token.setUsedAt(now);
            resetTokenRepository.save(token);
            throw AppException.badRequest("Bạn đã nhập sai mã quá nhiều lần. Vui lòng yêu cầu mã mới.");
        }

        String expectedHash = token.getCodeHash();
        String providedHash = sha256Hex(req.code().trim());
        if (!MessageDigest.isEqual(
                expectedHash.getBytes(StandardCharsets.UTF_8),
                providedHash.getBytes(StandardCharsets.UTF_8))) {
            int nextAttempts = token.getAttempts() + 1;
            token.setAttempts(nextAttempts);
            if (nextAttempts >= OTP_MAX_ATTEMPTS) {
                token.setUsedAt(now);
            }
            resetTokenRepository.save(token);
            int left = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
            throw AppException.badRequest(left > 0
                    ? "Mã xác nhận không đúng (còn " + left + " lần thử)"
                    : "Bạn đã nhập sai mã quá nhiều lần. Vui lòng yêu cầu mã mới.");
        }

        token.setUsedAt(now);
        resetTokenRepository.save(token);

        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(user.getId(), now);
    }

    private IssuedSession issueNewSession(User user) {
        String rawRefreshToken = persistNewRefreshToken(user.getId(), UUID.randomUUID().toString());
        return new IssuedSession(
                new AuthResponse(jwtService.generateAccessToken(user), toDto(user)),
                rawRefreshToken
        );
    }

    private String persistNewRefreshToken(Long userId, String familyId) {
        String rawToken = generateOpaqueRefreshToken();
        Instant now = Instant.now();
        RefreshToken entity = new RefreshToken();
        entity.setUserId(userId);
        entity.setTokenHash(sha256Hex(rawToken));
        entity.setFamilyId(familyId);
        entity.setExpiresAt(now.plusMillis(jwtService.getRefreshExpirationMs()));
        refreshTokenRepository.save(entity);
        return rawToken;
    }

    private static String generateOpaqueRefreshToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public static UserDto toDto(User u) {
        return new UserDto(
                u.getId(), u.getEmail(), u.getFullName(),
                u.getRole(), u.getTargetScore(), u.getAvatarUrl(), u.isEnabled(), u.getCreatedAt()
        );
    }
}
