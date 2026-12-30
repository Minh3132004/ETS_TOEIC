-- ============================================================================
-- TOEIC Studio — 25-Topic Vocabulary + TOEIC Grammar Roadmap & Checkpoints (V7)
-- ============================================================================

CREATE TABLE IF NOT EXISTS topic_vocab (
    id              BIGSERIAL PRIMARY KEY,
    source_id       VARCHAR(60)  NOT NULL UNIQUE,
    sort_order      INTEGER      NOT NULL,
    word            VARCHAR(220) NOT NULL,
    ipa             VARCHAR(200),
    part_of_speech  VARCHAR(80),
    meaning_vi      TEXT         NOT NULL,
    topic_id        VARCHAR(60)  NOT NULL,
    topic_order     INTEGER      NOT NULL,
    topic_title_vi  VARCHAR(160) NOT NULL,
    topic_title_en  VARCHAR(160) NOT NULL,
    target_band     VARCHAR(20)  NOT NULL,
    cefr_level      VARCHAR(10),
    examples_json   JSONB        NOT NULL DEFAULT '[]'::jsonb,
    mnemonic_tip    TEXT,
    paraphrase_pair VARCHAR(260)
);

CREATE INDEX IF NOT EXISTS idx_topic_vocab_topic ON topic_vocab(topic_order, sort_order);
CREATE INDEX IF NOT EXISTS idx_topic_vocab_band ON topic_vocab(target_band);
CREATE INDEX IF NOT EXISTS idx_topic_vocab_word ON topic_vocab(LOWER(word));

CREATE TABLE IF NOT EXISTS user_topic_vocab_progress (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT      REFERENCES users(id) ON DELETE CASCADE,
    guest_token     VARCHAR(100),
    topic_vocab_id  BIGINT      NOT NULL REFERENCES topic_vocab(id) ON DELETE CASCADE,
    mastered        BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_vocab_prog_user
    ON user_topic_vocab_progress(user_id, topic_vocab_id)
    WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_vocab_prog_guest
    ON user_topic_vocab_progress(guest_token, topic_vocab_id)
    WHERE guest_token IS NOT NULL AND user_id IS NULL;

CREATE TABLE IF NOT EXISTS toeic_grammar_lessons (
    id              BIGSERIAL PRIMARY KEY,
    slug            VARCHAR(120) NOT NULL UNIQUE,
    stage_key       VARCHAR(40)  NOT NULL,
    stage_order     INTEGER      NOT NULL,
    stage_title     VARCHAR(160) NOT NULL,
    target_band     VARCHAR(20)  NOT NULL,
    lesson_order    INTEGER      NOT NULL,
    global_order    INTEGER      NOT NULL,
    title           VARCHAR(300) NOT NULL,
    tagline         TEXT,
    minutes         INTEGER      NOT NULL DEFAULT 10,
    per_test_p5     DOUBLE PRECISION NOT NULL DEFAULT 0,
    per_test_p6     DOUBLE PRECISION NOT NULL DEFAULT 0,
    rule_formula    TEXT,
    rules_count     INTEGER      NOT NULL DEFAULT 0,
    practice_count  INTEGER      NOT NULL DEFAULT 0,
    sheet_json      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    pedagogy_json   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    practice_json   JSONB        NOT NULL DEFAULT '[]'::jsonb,
    tips_json       JSONB        NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_toeic_grammar_order ON toeic_grammar_lessons(global_order);

CREATE TABLE IF NOT EXISTS toeic_grammar_checkpoints (
    id              BIGSERIAL PRIMARY KEY,
    stage_key       VARCHAR(40)  NOT NULL UNIQUE,
    stage_order     INTEGER      NOT NULL,
    target_band     VARCHAR(20)  NOT NULL,
    title           VARCHAR(200) NOT NULL,
    pass_score      INTEGER      NOT NULL DEFAULT 7,
    total_questions INTEGER      NOT NULL DEFAULT 10,
    questions_json  JSONB        NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS user_toeic_grammar_progress (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       REFERENCES users(id) ON DELETE CASCADE,
    guest_token     VARCHAR(100),
    item_type       VARCHAR(20)  NOT NULL,
    item_key        VARCHAR(120) NOT NULL,
    completed       BOOLEAN      NOT NULL DEFAULT FALSE,
    best_score      INTEGER      NOT NULL DEFAULT 0,
    total_questions INTEGER      NOT NULL DEFAULT 0,
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_toeic_grammar_prog_user
    ON user_toeic_grammar_progress(user_id, item_type, item_key)
    WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_toeic_grammar_prog_guest
    ON user_toeic_grammar_progress(guest_token, item_type, item_key)
    WHERE guest_token IS NOT NULL AND user_id IS NULL;
