package com.etstoeic.dto;

import jakarta.validation.constraints.NotBlank;

import java.util.List;
import java.util.Map;

public final class ToeicGrammarDtos {
    private ToeicGrammarDtos() {}

    public record RoadmapLessonSummaryDto(
            Long id,
            String slug,
            String stageKey,
            int stageOrder,
            String stageTitle,
            String targetBand,
            int lessonOrder,
            int globalOrder,
            String title,
            String tagline,
            int minutes,
            double perTestP5,
            double perTestP6,
            int rulesCount,
            int practiceCount,
            boolean completed,
            int bestScore
    ) {}

    public record RoadmapCheckpointSummaryDto(
            Long id,
            String stageKey,
            int stageOrder,
            String targetBand,
            String title,
            int passScore,
            int totalQuestions,
            boolean passed,
            int bestScore
    ) {}

    public record RoadmapStageDto(
            String stageKey,
            int stageOrder,
            String stageTitle,
            String targetBand,
            int completedLessons,
            int totalLessons,
            List<RoadmapLessonSummaryDto> lessons,
            RoadmapCheckpointSummaryDto checkpoint
    ) {}

    public record RoadmapOverviewDto(
            int totalLessons,
            int completedLessons,
            int passedCheckpoints,
            int totalCheckpoints,
            List<RoadmapStageDto> stages
    ) {}

    public record RoadmapNavLinkDto(
            String slug,
            String title,
            String targetBand
    ) {}

    public record RoadmapLessonDetailDto(
            Long id,
            String slug,
            String stageKey,
            int stageOrder,
            String stageTitle,
            String targetBand,
            int lessonOrder,
            int globalOrder,
            String title,
            String tagline,
            int minutes,
            double perTestP5,
            double perTestP6,
            String ruleFormula,
            Map<String, Object> sheet,
            Map<String, Object> pedagogy,
            List<Map<String, Object>> practice,
            List<Map<String, Object>> tips,
            boolean completed,
            int bestScore,
            RoadmapNavLinkDto prevLesson,
            RoadmapNavLinkDto nextLesson
    ) {}

    public record RoadmapCheckpointDetailDto(
            Long id,
            String stageKey,
            int stageOrder,
            String targetBand,
            String title,
            int passScore,
            int totalQuestions,
            List<Map<String, Object>> questions,
            boolean passed,
            int bestScore
    ) {}

    public record SaveRoadmapProgressRequest(
            @NotBlank String itemType,
            @NotBlank String itemKey,
            Boolean completed,
            Integer score,
            Integer totalQuestions
    ) {}

    public record RoadmapProgressResultDto(
            String itemType,
            String itemKey,
            boolean completed,
            int bestScore,
            int totalQuestions
    ) {}
}
