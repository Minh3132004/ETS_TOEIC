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

    @Query("""
        SELECT v FROM VocabEntry v
        WHERE (:q IS NULL OR :q = '' OR LOWER(v.word) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(v.meaningVi) LIKE LOWER(CONCAT('%', :q, '%')))
          AND (:cefr IS NULL OR :cefr = '' OR UPPER(v.cefrLevel) = UPPER(:cefr))
          AND (:part IS NULL OR v.partNumber = :part)
        ORDER BY v.word ASC, v.id ASC
    """)
    Page<VocabEntry> searchDictionary(
            @Param("q") String query,
            @Param("cefr") String cefr,
            @Param("part") Integer part,
            Pageable pageable
    );
}
