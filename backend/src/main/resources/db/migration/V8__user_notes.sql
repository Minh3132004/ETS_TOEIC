-- ============================================================================
-- TOEIC Studio — Global Floating Notes Notebook (Flyway V8)
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_notes (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT       REFERENCES users(id) ON DELETE CASCADE,
    guest_token VARCHAR(100),
    title       VARCHAR(200) NOT NULL DEFAULT '',
    content     TEXT         NOT NULL DEFAULT '',
    color       VARCHAR(20)  NOT NULL DEFAULT 'default',
    pinned      BOOLEAN      NOT NULL DEFAULT FALSE,
    page_path   VARCHAR(300),
    page_label  VARCHAR(200),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notes_user
    ON user_notes(user_id, pinned DESC, updated_at DESC)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_notes_guest
    ON user_notes(guest_token, pinned DESC, updated_at DESC)
    WHERE guest_token IS NOT NULL AND user_id IS NULL;
