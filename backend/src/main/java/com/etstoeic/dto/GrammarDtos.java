package com.etstoeic.dto;

import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.Map;

public class GrammarDtos {
    public record GrammarCategoryDto(
            String slug,
            String title,
            int order,
            int totalLessons,
            int completedLessons
    ) {}

    public record GrammarLessonSummaryDto(
            Long id,
            String slug,
            String categorySlug,
            String categoryTitle,
            int categoryOrder,
            int lessonOrder,
            int globalOrder,
            String titleVi,
            String titleEn,
            String cefrLevel,
            String summary,
            int quizCount,
            boolean completed,
            int bestQuizScore
    ) {}

    public record GrammarOverviewDto(
            int totalLessons,
            int completedCount,
            List<GrammarCategoryDto> categories,
            Map<String, Integer> cefrCounts,
            List<GrammarLessonSummaryDto> lessons
    ) {}

    public record GrammarNavLinkDto(
            String slug,
            String titleVi,
            String cefrLevel,
            int lessonOrder
    ) {}

    public record GrammarLessonDetailDto(
            Long id,
            String slug,
            String categorySlug,
            String categoryTitle,
            int lessonOrder,
            int categoryTotal,
            int globalOrder,
            String titleVi,
            String titleEn,
            String cefrLevel,
            String summary,
            List<Map<String, String>> sections,
            String contentHtml,
            List<Map<String, Object>> quizzes,
            boolean completed,
            int bestQuizScore,
            int quizTotal,
            GrammarNavLinkDto prevLesson,
            GrammarNavLinkDto nextLesson
    ) {}

    public record SaveGrammarProgressRequest(
            @NotNull Long lessonId,
            Boolean completed,
            Integer quizScore,
            Integer quizTotal
    ) {}

    public record GrammarProgressResultDto(
            Long lessonId,
            boolean completed,
            int bestQuizScore,
            int quizTotal
    ) {}
}
