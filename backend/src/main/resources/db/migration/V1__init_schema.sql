-- ============================================================================
-- ETS TOEIC Studio — Initial PostgreSQL Schema (Flyway V1)
-- ============================================================================

CREATE TABLE users (
    id              BIGSERIAL PRIMARY KEY,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(255) NOT NULL,
    role            VARCHAR(20)  NOT NULL DEFAULT 'USER',
    target_score    INTEGER      NOT NULL DEFAULT 750,
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE test_collections (
    id              BIGSERIAL PRIMARY KEY,
    year            INTEGER      NOT NULL UNIQUE,
    title           VARCHAR(120) NOT NULL,
    description     TEXT,
    display_order   INTEGER      NOT NULL DEFAULT 0
);

CREATE TABLE exam_tests (
    id               BIGSERIAL PRIMARY KEY,
    collection_id    BIGINT       NOT NULL REFERENCES test_collections(id) ON DELETE CASCADE,
    year             INTEGER      NOT NULL,
    test_number      INTEGER      NOT NULL,
    slug             VARCHAR(120) NOT NULL UNIQUE,
    title            VARCHAR(180) NOT NULL,
    audio_full_url   VARCHAR(500),
    audio_part_urls  JSONB        NOT NULL DEFAULT '{}'::jsonb,
    has_audio        BOOLEAN      NOT NULL DEFAULT FALSE,
    total_questions  INTEGER      NOT NULL DEFAULT 200,
    duration_minutes INTEGER      NOT NULL DEFAULT 120,
    published        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_exam_tests_year_number UNIQUE (year, test_number)
);
CREATE INDEX idx_exam_tests_year ON exam_tests(year);
CREATE INDEX idx_exam_tests_published ON exam_tests(published);

CREATE TABLE question_groups (
    id              BIGSERIAL PRIMARY KEY,
    test_id         BIGINT      NOT NULL REFERENCES exam_tests(id) ON DELETE CASCADE,
    part_number     INTEGER     NOT NULL,
    question_start  INTEGER     NOT NULL,
    question_end    INTEGER     NOT NULL,
    instruction     TEXT,
    passage_en      TEXT,
    passage_vi      TEXT,
    image_url       VARCHAR(500),
    CONSTRAINT uq_qgroup_test_range UNIQUE (test_id, question_start, question_end)
);
CREATE INDEX idx_qgroup_test_part ON question_groups(test_id, part_number);

CREATE TABLE questions (
    id                      BIGSERIAL PRIMARY KEY,
    test_id                 BIGINT   NOT NULL REFERENCES exam_tests(id) ON DELETE CASCADE,
    group_id                BIGINT   REFERENCES question_groups(id) ON DELETE SET NULL,
    question_number         INTEGER  NOT NULL,
    part_number             INTEGER  NOT NULL,
    question_text           TEXT,
    question_text_vi        TEXT,
    transcript_question_en  TEXT,
    options_json            JSONB    NOT NULL DEFAULT '{}'::jsonb,
    transcript_options_en   JSONB    NOT NULL DEFAULT '{}'::jsonb,
    options_vi_json         JSONB    NOT NULL DEFAULT '{}'::jsonb,
    correct_answer          CHAR(1)  NOT NULL,
    explanation_vi          TEXT,
    image_url               VARCHAR(500),
    CONSTRAINT uq_questions_test_num UNIQUE (test_id, question_number)
);
CREATE INDEX idx_questions_test_part ON questions(test_id, part_number);
CREATE INDEX idx_questions_group ON questions(group_id);

CREATE TABLE vocab_entries (
    id              BIGSERIAL PRIMARY KEY,
    test_id         BIGINT       NOT NULL REFERENCES exam_tests(id) ON DELETE CASCADE,
    part_number     INTEGER      NOT NULL,
    question_number INTEGER,
    word            VARCHAR(200) NOT NULL,
    part_of_speech  VARCHAR(80),
    cefr_level      VARCHAR(12),
    ipa_us          VARCHAR(150),
    ipa_uk          VARCHAR(150),
    meaning_vi      TEXT,
    example_en      TEXT,
    example_vi      TEXT,
    collocations    TEXT,
    synonyms        TEXT,
    antonyms        TEXT,
    word_family     TEXT,
    toeic_tip       TEXT
);
CREATE INDEX idx_vocab_test_q ON vocab_entries(test_id, question_number);
CREATE INDEX idx_vocab_word_lower ON vocab_entries(LOWER(word));
CREATE INDEX idx_vocab_cefr ON vocab_entries(cefr_level);

CREATE TABLE exam_attempts (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT      REFERENCES users(id) ON DELETE CASCADE,
    guest_token         VARCHAR(100),
    test_id             BIGINT      NOT NULL REFERENCES exam_tests(id) ON DELETE CASCADE,
    mode                VARCHAR(20) NOT NULL,
    selected_parts_json JSONB       NOT NULL DEFAULT '[1,2,3,4,5,6,7]'::jsonb,
    time_limit_seconds  INTEGER     NOT NULL DEFAULT 7200,
    elapsed_seconds     INTEGER     NOT NULL DEFAULT 0,
    status              VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
    listening_correct   INTEGER     NOT NULL DEFAULT 0,
    reading_correct     INTEGER     NOT NULL DEFAULT 0,
    total_correct       INTEGER     NOT NULL DEFAULT 0,
    total_answered      INTEGER     NOT NULL DEFAULT 0,
    total_questions     INTEGER     NOT NULL DEFAULT 200,
    listening_score     INTEGER     NOT NULL DEFAULT 0,
    reading_score       INTEGER     NOT NULL DEFAULT 0,
    total_score         INTEGER     NOT NULL DEFAULT 0,
    part_breakdown_json JSONB       NOT NULL DEFAULT '{}'::jsonb,
    highlights_json     JSONB       NOT NULL DEFAULT '{}'::jsonb,
    started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submitted_at        TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_attempts_user ON exam_attempts(user_id, started_at DESC);
CREATE INDEX idx_attempts_guest ON exam_attempts(guest_token, started_at DESC);
CREATE INDEX idx_attempts_test ON exam_attempts(test_id);

CREATE TABLE attempt_answers (
    id              BIGSERIAL PRIMARY KEY,
    attempt_id      BIGINT  NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
    question_id     BIGINT  NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    question_number INTEGER NOT NULL,
    selected_answer CHAR(1),
    is_correct      BOOLEAN,
    flagged         BOOLEAN NOT NULL DEFAULT FALSE,
    note            TEXT,
    CONSTRAINT uq_attempt_answer_qnum UNIQUE (attempt_id, question_number)
);
CREATE INDEX idx_attempt_answers_attempt ON attempt_answers(attempt_id);

CREATE TABLE user_vocab (
    id               BIGSERIAL PRIMARY KEY,
    user_id          BIGINT           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vocab_entry_id   BIGINT           REFERENCES vocab_entries(id) ON DELETE SET NULL,
    word             VARCHAR(200)     NOT NULL,
    part_of_speech   VARCHAR(80),
    cefr_level       VARCHAR(12),
    ipa_us           VARCHAR(150),
    ipa_uk           VARCHAR(150),
    meaning_vi       TEXT             NOT NULL,
    example_en       TEXT,
    example_vi       TEXT,
    collocations     TEXT,
    synonyms         TEXT,
    antonyms         TEXT,
    word_family      TEXT,
    toeic_tip        TEXT,
    personal_note    TEXT,
    repetitions      INTEGER          NOT NULL DEFAULT 0,
    interval_days    INTEGER          NOT NULL DEFAULT 0,
    ease_factor      DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    next_review_at   TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    last_reviewed_at TIMESTAMPTZ,
    created_at       TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_vocab_word UNIQUE (user_id, word)
);
CREATE INDEX idx_user_vocab_due ON user_vocab(user_id, next_review_at);
