-- ============================================================================
-- ETS TOEIC Studio — Per-Question/Group Audio + Dictation Studio (Flyway V4)
-- ============================================================================

-- 1. Individual audio URLs for Listening questions (Part 1-2) & groups (Part 3-4)
ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS audio_url VARCHAR(500);

ALTER TABLE question_groups
    ADD COLUMN IF NOT EXISTS audio_url VARCHAR(500);

-- 2. Summary metadata on exam_tests for fast catalog listing
ALTER TABLE exam_tests
    ADD COLUMN IF NOT EXISTS has_question_audio BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS has_dictation BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS dictation_segment_count INTEGER NOT NULL DEFAULT 0;

-- 3. Sentence-level Dictation segments (from Nghe chep TOEIC 2019-2027)
CREATE TABLE IF NOT EXISTS dictation_segments (
    id              BIGSERIAL PRIMARY KEY,
    test_id         BIGINT       NOT NULL REFERENCES exam_tests(id) ON DELETE CASCADE,
    part_number     INTEGER      NOT NULL,
    question_start  INTEGER      NOT NULL,
    question_end    INTEGER      NOT NULL,
    segment_index   INTEGER      NOT NULL,
    label           VARCHAR(30),
    text_en         TEXT         NOT NULL,
    text_vi         TEXT,
    blanks_json     JSONB        NOT NULL DEFAULT '[]'::jsonb,
    vocab_json      JSONB        NOT NULL DEFAULT '[]'::jsonb,
    audio_url       VARCHAR(500),
    CONSTRAINT uq_dictation_segment UNIQUE (test_id, part_number, question_start, segment_index)
);
CREATE INDEX IF NOT EXISTS idx_dictation_test_part
    ON dictation_segments(test_id, part_number, question_start, segment_index);

-- 4. Per-user / per-guest dictation progress (supports both FILL_BLANK and FULL_TYPING)
CREATE TABLE IF NOT EXISTS user_dictation_progress (
    id               BIGSERIAL PRIMARY KEY,
    user_id          BIGINT      REFERENCES users(id) ON DELETE CASCADE,
    guest_token      VARCHAR(100),
    segment_id       BIGINT      NOT NULL REFERENCES dictation_segments(id) ON DELETE CASCADE,
    mode             VARCHAR(20) NOT NULL,
    completed        BOOLEAN     NOT NULL DEFAULT FALSE,
    accuracy_percent INTEGER     NOT NULL DEFAULT 0,
    attempts         INTEGER     NOT NULL DEFAULT 1,
    last_answer      TEXT,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_dictation_progress_user
    ON user_dictation_progress(user_id, segment_id, mode)
    WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_dictation_progress_guest
    ON user_dictation_progress(guest_token, segment_id, mode)
    WHERE guest_token IS NOT NULL AND user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_dictation_progress_user_lookup
    ON user_dictation_progress(user_id, segment_id);
CREATE INDEX IF NOT EXISTS idx_dictation_progress_guest_lookup
    ON user_dictation_progress(guest_token, segment_id);
