-- Performance indexes for high-volume vocabulary notebooks, flashcard queues, and attempt analytics
CREATE INDEX IF NOT EXISTS idx_user_vocab_user_created
    ON user_vocab(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_vocab_user_word_lower
    ON user_vocab(user_id, LOWER(word));

CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_status_submitted
    ON exam_attempts(user_id, status, submitted_at ASC);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_guest_status_submitted
    ON exam_attempts(guest_token, status, submitted_at ASC);
