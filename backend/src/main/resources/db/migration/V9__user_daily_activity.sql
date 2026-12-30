-- ============================================================================
-- TOEIC Studio — Daily Login & Study Activity Heatmap (Flyway V9)
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_daily_activity (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_date   DATE         NOT NULL,
    login_count     INTEGER      NOT NULL DEFAULT 0,
    study_actions   INTEGER      NOT NULL DEFAULT 0,
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_daily_activity UNIQUE (user_id, activity_date)
);

CREATE INDEX IF NOT EXISTS idx_user_daily_activity_lookup
    ON user_daily_activity(user_id, activity_date DESC);

-- Backfill existing user signups & submitted exams into daily activity (UTC+7)
INSERT INTO user_daily_activity (user_id, activity_date, login_count, study_actions, updated_at)
SELECT id, (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 1, 0, created_at
FROM users
ON CONFLICT (user_id, activity_date) DO NOTHING;

INSERT INTO user_daily_activity (user_id, activity_date, login_count, study_actions, updated_at)
SELECT user_id,
       (COALESCE(submitted_at, started_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
       1,
       COUNT(*),
       MAX(COALESCE(submitted_at, started_at))
FROM exam_attempts
WHERE user_id IS NOT NULL AND status = 'SUBMITTED'
GROUP BY user_id, (COALESCE(submitted_at, started_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
ON CONFLICT (user_id, activity_date) DO UPDATE
SET login_count = GREATEST(user_daily_activity.login_count, 1),
    study_actions = user_daily_activity.study_actions + EXCLUDED.study_actions,
    updated_at = GREATEST(user_daily_activity.updated_at, EXCLUDED.updated_at);
