package com.etstoeic.infrastructure.scheduler;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nightly housekeeping to prevent unbounded table growth on the 20GB VPS disk:
 * - Removes expired password reset OTPs older than 7 days
 * - Removes abandoned anonymous IN_PROGRESS exam attempts older than 30 days (answers cascade)
 */
@Service
public class MaintenanceScheduler {
    private static final Logger log = LoggerFactory.getLogger(MaintenanceScheduler.class);

    private final JdbcTemplate jdbcTemplate;

    public MaintenanceScheduler(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Scheduled(cron = "0 0 3 * * *", zone = "Asia/Ho_Chi_Minh")
    @Transactional
    public void cleanupStaleRecords() {
        try {
            int deletedOtps = jdbcTemplate.update(
                    "DELETE FROM password_reset_tokens WHERE expires_at < NOW() - INTERVAL '7 days'"
            );
            int deletedRefreshTokens = jdbcTemplate.update(
                    """
                    DELETE FROM refresh_tokens
                     WHERE expires_at < NOW() - INTERVAL '7 days'
                        OR (revoked_at IS NOT NULL AND revoked_at < NOW() - INTERVAL '7 days')
                    """
            );
            int deletedAttempts = jdbcTemplate.update(
                    """
                    DELETE FROM exam_attempts
                     WHERE user_id IS NULL
                       AND status = 'IN_PROGRESS'
                       AND updated_at < NOW() - INTERVAL '30 days'
                    """
            );
            if (deletedOtps > 0 || deletedRefreshTokens > 0 || deletedAttempts > 0) {
                log.info("Nightly maintenance cleaned {} expired OTP tokens, {} stale refresh tokens, and {} abandoned guest attempts.",
                        deletedOtps, deletedRefreshTokens, deletedAttempts);
            }
        } catch (Exception e) {
            log.warn("Nightly maintenance cleanup failed: {}", e.getMessage());
        }
    }
}
