-- ============================================================================
-- ETS TOEIC Studio — 1000 Common TOEIC Vocabulary (Flyway V2)
-- ============================================================================

CREATE TABLE common_vocab (
    id              BIGSERIAL PRIMARY KEY,
    rank_order      INTEGER      NOT NULL UNIQUE,
    unit_number     INTEGER      NOT NULL,
    word            VARCHAR(200) NOT NULL,
    part_of_speech  VARCHAR(60),
    ipa             VARCHAR(180),
    meaning_vi      TEXT         NOT NULL
);
CREATE INDEX idx_common_vocab_unit ON common_vocab(unit_number, rank_order);
CREATE INDEX idx_common_vocab_word ON common_vocab(LOWER(word));

CREATE TABLE user_common_vocab_progress (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    common_vocab_id BIGINT      NOT NULL REFERENCES common_vocab(id) ON DELETE CASCADE,
    mastered        BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_common_vocab UNIQUE (user_id, common_vocab_id)
);
CREATE INDEX idx_user_common_vocab_user ON user_common_vocab_progress(user_id);
