package com.etstoeic.repository;

import com.etstoeic.entity.GrammarLesson;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface GrammarLessonRepository extends JpaRepository<GrammarLesson, Long> {
    record GrammarSummaryRow(
            Long id,
            String slug,
            String categorySlug,
            String categoryTitle,
            Integer categoryOrder,
            Integer lessonOrder,
            Integer globalOrder,
            String titleVi,
            String titleEn,
            String cefrLevel,
            String summary,
            Integer quizCount
    ) {}

    List<GrammarLesson> findAllByOrderByGlobalOrderAsc();

    @Query("""
        SELECT new com.etstoeic.repository.GrammarLessonRepository$GrammarSummaryRow(
            g.id, g.slug, g.categorySlug, g.categoryTitle, g.categoryOrder,
            g.lessonOrder, g.globalOrder, g.titleVi, g.titleEn, g.cefrLevel,
            g.summary, g.quizCount
        )
        FROM GrammarLesson g
        ORDER BY g.globalOrder ASC
    """)
    List<GrammarSummaryRow> findAllSummariesOrderByGlobalOrderAsc();

    Optional<GrammarLesson> findBySlug(String slug);
}
