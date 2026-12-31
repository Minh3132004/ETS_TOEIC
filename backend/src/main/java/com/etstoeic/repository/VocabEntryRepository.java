package com.etstoeic.repository;

import com.etstoeic.entity.VocabEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface VocabEntryRepository extends JpaRepository<VocabEntry, Long> {
    List<VocabEntry> findByTestIdOrderByQuestionNumberAscIdAsc(Long testId);

    /**
     * Fast pre-deduplicated year vocabulary backed by mv_vocab_by_year (V11).
     */
    @Query(
            value = """
                SELECT id, test_id, part_number, question_number, word, part_of_speech,
                       cefr_level, ipa_us, ipa_uk, meaning_vi, example_en, example_vi,
                       collocations, synonyms, antonyms, word_family, toeic_tip
                FROM mv_vocab_by_year
                WHERE year = :year
                ORDER BY word_lower ASC, id ASC
            """,
            nativeQuery = true
    )
    List<VocabEntry> findDistinctByYear(@Param("year") int year);

    /**
     * Fast year-scoped dictionary browse/search backed by mv_vocab_by_year + pg_trgm GIN indexes.
     */
    @Query(
            value = """
                SELECT id, test_id, part_number, question_number, word, part_of_speech,
                       cefr_level, ipa_us, ipa_uk, meaning_vi, example_en, example_vi,
                       collocations, synonyms, antonyms, word_family, toeic_tip
                FROM mv_vocab_by_year
                WHERE year = :year
                  AND (:cefr = '' OR cefr_upper = UPPER(:cefr))
                  AND (:q = '' OR word_lower LIKE LOWER(CONCAT('%', :q, '%'))
                              OR LOWER(COALESCE(meaning_vi, '')) LIKE LOWER(CONCAT('%', :q, '%')))
                ORDER BY word_lower ASC, id ASC
            """,
            countQuery = """
                SELECT COUNT(*)
                FROM mv_vocab_by_year
                WHERE year = :year
                  AND (:cefr = '' OR cefr_upper = UPPER(:cefr))
                  AND (:q = '' OR word_lower LIKE LOWER(CONCAT('%', :q, '%'))
                              OR LOWER(COALESCE(meaning_vi, '')) LIKE LOWER(CONCAT('%', :q, '%')))
            """,
            nativeQuery = true
    )
    Page<VocabEntry> searchDictionaryByYear(
            @Param("year") int year,
            @Param("q") String query,
            @Param("cefr") String cefr,
            Pageable pageable
    );

    /**
     * Fast global canonical dictionary browse/search backed by mv_vocab_canonical + pg_trgm GIN indexes.
     */
    @Query(
            value = """
                SELECT id, test_id, part_number, question_number, word, part_of_speech,
                       cefr_level, ipa_us, ipa_uk, meaning_vi, example_en, example_vi,
                       collocations, synonyms, antonyms, word_family, toeic_tip
                FROM mv_vocab_canonical
                WHERE (:cefr = '' OR cefr_upper = UPPER(:cefr))
                  AND (:q = '' OR word_lower LIKE LOWER(CONCAT('%', :q, '%'))
                              OR LOWER(COALESCE(meaning_vi, '')) LIKE LOWER(CONCAT('%', :q, '%')))
                ORDER BY word_lower ASC, id ASC
            """,
            countQuery = """
                SELECT COUNT(*)
                FROM mv_vocab_canonical
                WHERE (:cefr = '' OR cefr_upper = UPPER(:cefr))
                  AND (:q = '' OR word_lower LIKE LOWER(CONCAT('%', :q, '%'))
                              OR LOWER(COALESCE(meaning_vi, '')) LIKE LOWER(CONCAT('%', :q, '%')))
            """,
            nativeQuery = true
    )
    Page<VocabEntry> searchDictionaryCanonical(
            @Param("q") String query,
            @Param("cefr") String cefr,
            Pageable pageable
    );

    /**
     * Filtered dictionary query when narrowed by specific testId or partNumber.
     */
    @Query(
            value = """
                SELECT d.* FROM (
                    SELECT DISTINCT ON (LOWER(TRIM(v.word))) v.*
                    FROM vocab_entries v
                    JOIN exam_tests t ON t.id = v.test_id
                    WHERE t.published = TRUE
                      AND (:q = '' OR LOWER(v.word) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(COALESCE(v.meaning_vi, '')) LIKE LOWER(CONCAT('%', :q, '%')))
                      AND (:cefr = '' OR UPPER(v.cefr_level) = UPPER(:cefr))
                      AND (:part = 0 OR v.part_number = :part)
                      AND (:year = 0 OR t.year = :year)
                      AND (:testId = 0 OR v.test_id = :testId)
                    ORDER BY LOWER(TRIM(v.word)) ASC,
                             (CASE WHEN v.example_en IS NOT NULL AND v.example_en <> '' THEN 1 ELSE 0 END) DESC,
                             (CASE WHEN v.ipa_us IS NOT NULL AND v.ipa_us <> '' THEN 1 ELSE 0 END) DESC,
                             LENGTH(COALESCE(v.meaning_vi, '')) DESC,
                             v.id ASC
                ) d
                ORDER BY
                    CASE WHEN :testId > 0 THEN COALESCE(d.question_number, 999) ELSE 0 END ASC,
                    LOWER(TRIM(d.word)) ASC,
                    d.id ASC
            """,
            countQuery = """
                SELECT COUNT(DISTINCT LOWER(TRIM(v.word)))
                FROM vocab_entries v
                JOIN exam_tests t ON t.id = v.test_id
                WHERE t.published = TRUE
                  AND (:q = '' OR LOWER(v.word) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(COALESCE(v.meaning_vi, '')) LIKE LOWER(CONCAT('%', :q, '%')))
                  AND (:cefr = '' OR UPPER(v.cefr_level) = UPPER(:cefr))
                  AND (:part = 0 OR v.part_number = :part)
                  AND (:year = 0 OR t.year = :year)
                  AND (:testId = 0 OR v.test_id = :testId)
            """,
            nativeQuery = true
    )
    Page<VocabEntry> searchDictionary(
            @Param("q") String query,
            @Param("cefr") String cefr,
            @Param("part") int part,
            @Param("year") int year,
            @Param("testId") long testId,
            Pageable pageable
    );
}
