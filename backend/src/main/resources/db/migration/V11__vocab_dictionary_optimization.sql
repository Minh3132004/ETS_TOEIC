-- ============================================================================
-- ETS TOEIC Studio — Dictionary Materialized Views & pg_trgm Indexes (Flyway V11)
-- Eliminates full-table DISTINCT ON + 5-column disk-spilling sorts on 57k vocab rows.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Pre-deduplicated canonical vocabulary per ETS year (hottest dictionary browse path)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_vocab_by_year AS
SELECT DISTINCT ON (t.year, LOWER(TRIM(v.word)))
    v.id,
    v.test_id,
    t.year,
    v.part_number,
    v.question_number,
    v.word,
    LOWER(TRIM(v.word)) AS word_lower,
    v.part_of_speech,
    v.cefr_level,
    UPPER(COALESCE(v.cefr_level, '')) AS cefr_upper,
    v.ipa_us,
    v.ipa_uk,
    v.meaning_vi,
    v.example_en,
    v.example_vi,
    v.collocations,
    v.synonyms,
    v.antonyms,
    v.word_family,
    v.toeic_tip
FROM vocab_entries v
JOIN exam_tests t ON t.id = v.test_id
WHERE t.published = TRUE
ORDER BY t.year DESC,
         LOWER(TRIM(v.word)) ASC,
         (CASE WHEN v.example_en IS NOT NULL AND v.example_en <> '' THEN 1 ELSE 0 END) DESC,
         (CASE WHEN v.ipa_us IS NOT NULL AND v.ipa_us <> '' THEN 1 ELSE 0 END) DESC,
         LENGTH(COALESCE(v.meaning_vi, '')) DESC,
         v.id ASC;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_vocab_by_year_key
    ON mv_vocab_by_year (year, word_lower);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_by_year_sort
    ON mv_vocab_by_year (year, word_lower, id);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_by_year_cefr
    ON mv_vocab_by_year (year, cefr_upper);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_by_year_word_trgm
    ON mv_vocab_by_year USING gin (word_lower gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_by_year_meaning_trgm
    ON mv_vocab_by_year USING gin (LOWER(COALESCE(meaning_vi, '')) gin_trgm_ops);

-- 2. Pre-deduplicated global canonical vocabulary across all published tests (~7.8k unique words)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_vocab_canonical AS
SELECT DISTINCT ON (LOWER(TRIM(v.word)))
    v.id,
    v.test_id,
    v.part_number,
    v.question_number,
    v.word,
    LOWER(TRIM(v.word)) AS word_lower,
    v.part_of_speech,
    v.cefr_level,
    UPPER(COALESCE(v.cefr_level, '')) AS cefr_upper,
    v.ipa_us,
    v.ipa_uk,
    v.meaning_vi,
    v.example_en,
    v.example_vi,
    v.collocations,
    v.synonyms,
    v.antonyms,
    v.word_family,
    v.toeic_tip
FROM vocab_entries v
JOIN exam_tests t ON t.id = v.test_id
WHERE t.published = TRUE
ORDER BY LOWER(TRIM(v.word)) ASC,
         (CASE WHEN v.example_en IS NOT NULL AND v.example_en <> '' THEN 1 ELSE 0 END) DESC,
         (CASE WHEN v.ipa_us IS NOT NULL AND v.ipa_us <> '' THEN 1 ELSE 0 END) DESC,
         LENGTH(COALESCE(v.meaning_vi, '')) DESC,
         v.id ASC;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_vocab_canonical_word
    ON mv_vocab_canonical (word_lower);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_canonical_sort
    ON mv_vocab_canonical (word_lower, id);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_canonical_cefr
    ON mv_vocab_canonical (cefr_upper);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_canonical_word_trgm
    ON mv_vocab_canonical USING gin (word_lower gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mv_vocab_canonical_meaning_trgm
    ON mv_vocab_canonical USING gin (LOWER(COALESCE(meaning_vi, '')) gin_trgm_ops);

-- 3. Trigram & expression indexes on base table for part/test-filtered queries
CREATE INDEX IF NOT EXISTS idx_vocab_entries_word_trgm
    ON vocab_entries USING gin (LOWER(word) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_vocab_entries_meaning_trgm
    ON vocab_entries USING gin (LOWER(COALESCE(meaning_vi, '')) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_vocab_entries_cefr_upper
    ON vocab_entries (UPPER(cefr_level));
