package com.etstoeic.repository;

import com.etstoeic.entity.ToeicGrammarLesson;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ToeicGrammarLessonRepository extends JpaRepository<ToeicGrammarLesson, Long> {
    record RoadmapLessonSummaryRow(
            Long id,
            String slug,
            String stageKey,
            Integer stageOrder,
            String stageTitle,
            String targetBand,
            Integer lessonOrder,
            Integer globalOrder,
            String title,
            String tagline,
            Integer minutes,
            Double perTestP5,
            Double perTestP6,
            Integer rulesCount,
            Integer practiceCount
    ) {}

    List<ToeicGrammarLesson> findAllByOrderByGlobalOrderAsc();

    @Query("""
        SELECT new com.etstoeic.repository.ToeicGrammarLessonRepository$RoadmapLessonSummaryRow(
            l.id, l.slug, l.stageKey, l.stageOrder, l.stageTitle, l.targetBand,
            l.lessonOrder, l.globalOrder, l.title, l.tagline, l.minutes,
            l.perTestP5, l.perTestP6, l.rulesCount, l.practiceCount
        )
        FROM ToeicGrammarLesson l
        ORDER BY l.globalOrder ASC
    """)
    List<RoadmapLessonSummaryRow> findAllSummariesOrderByGlobalOrderAsc();

    Optional<ToeicGrammarLesson> findBySlug(String slug);
}
