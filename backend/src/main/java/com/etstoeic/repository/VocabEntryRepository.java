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

    @Query(
            value = """
                SELECT DISTINCT ON (LOWER(TRIM(v.word))) v.*
                FROM vocab_entries v
                JOIN exam_tests t ON t.id = v.test_id
                WHERE t.published = TRUE AND t.year = :year
                ORDER BY LOWER(TRIM(v.word)) ASC,
                         (CASE WHEN v.example_en IS NOT NULL AND v.example_en <> '' THEN 1 ELSE 0 END) DESC,
                         (CASE WHEN v.ipa_us IS NOT NULL AND v.ipa_us <> '' THEN 1 ELSE 0 END) DESC,
                         LENGTH(COALESCE(v.meaning_vi, '')) DESC,
                         v.id ASC
            """,
            nativeQuery = true
    )
    List<VocabEntry> findDistinctByYear(@Param("year") int year);

    @Query(
            value = """
                SELECT d.* FROM (
                    SELECT DISTINCT ON (LOWER(TRIM(v.word))) v.*
                    FROM vocab_entries v
                    JOIN exam_tests t ON t.id = v.test_id
                    WHERE t.published = TRUE
                      AND (:q = '' OR LOWER(v.word) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(v.meaning_vi) LIKE LOWER(CONCAT('%', :q, '%')))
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
                  AND (:q = '' OR LOWER(v.word) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(v.meaning_vi) LIKE LOWER(CONCAT('%', :q, '%')))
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
