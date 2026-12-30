-- ============================================================================
-- ETS TOEIC Studio — Align single-char answer columns to VARCHAR(1) for JPA/Hibernate 6
-- ============================================================================

ALTER TABLE questions ALTER COLUMN correct_answer TYPE VARCHAR(1);
ALTER TABLE attempt_answers ALTER COLUMN selected_answer TYPE VARCHAR(1);
