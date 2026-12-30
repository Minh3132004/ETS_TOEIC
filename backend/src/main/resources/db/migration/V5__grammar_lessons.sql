-- ============================================================================
-- TOEIC Studio — Grammar Hub (131 Lessons + Quick-Check Quizzes) (Flyway V5)
-- ============================================================================

CREATE TABLE IF NOT EXISTS grammar_lessons (
    id              BIGSERIAL PRIMARY KEY,
    slug            VARCHAR(200) NOT NULL UNIQUE,
    category_slug   VARCHAR(60)  NOT NULL,
    category_title  VARCHAR(160) NOT NULL,
    category_order  INTEGER      NOT NULL,
    lesson_order    INTEGER      NOT NULL,
    global_order    INTEGER      NOT NULL,
    title_vi        VARCHAR(300) NOT NULL,
    title_en        VARCHAR(300),
    cefr_level      VARCHAR(10)  NOT NULL,
    summary         TEXT,
    sections_json   JSONB        NOT NULL DEFAULT '[]'::jsonb,
    content_html    TEXT         NOT NULL,
    quizzes_json    JSONB        NOT NULL DEFAULT '[]'::jsonb,
    quiz_count      INTEGER      NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_grammar_lessons_cat_order
    ON grammar_lessons(category_order, lesson_order);
CREATE INDEX IF NOT EXISTS idx_grammar_lessons_cefr
    ON grammar_lessons(cefr_level);

CREATE TABLE IF NOT EXISTS user_grammar_progress (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT      REFERENCES users(id) ON DELETE CASCADE,
    guest_token  VARCHAR(100),
    lesson_id    BIGINT      NOT NULL REFERENCES grammar_lessons(id) ON DELETE CASCADE,
    completed    BOOLEAN     NOT NULL DEFAULT FALSE,
    quiz_score   INTEGER     NOT NULL DEFAULT 0,
    quiz_total   INTEGER     NOT NULL DEFAULT 0,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_grammar_progress_user
    ON user_grammar_progress(user_id, lesson_id)
    WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_grammar_progress_guest
    ON user_grammar_progress(guest_token, lesson_id)
    WHERE guest_token IS NOT NULL AND user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_grammar_progress_user_lookup
    ON user_grammar_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_grammar_progress_guest_lookup
    ON user_grammar_progress(guest_token);
