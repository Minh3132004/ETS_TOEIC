package com.etstoeic.dto;

import java.time.Instant;
import java.util.List;

public final class AnalyticsDtos {
    private AnalyticsDtos() {}

    public record PartStatDto(
            Integer partNumber,
            String title,
            long totalCorrect,
            long totalQuestions,
            double accuracyPercent
    ) {}

    public record ScoreTrendPointDto(
            Long attemptId,
            String testTitle,
            String mode,
            Integer listeningScore,
            Integer readingScore,
            Integer totalScore,
            double accuracyPercent,
            Instant submittedAt
    ) {}

    public record AnalyticsOverviewDto(
            long totalAttempts,
            long completedFullTests,
            Integer highestScore,
            Integer averageScore,
            Integer targetScore,
            long totalQuestionsAnswered,
            double overallAccuracyPercent,
            long savedVocabCount,
            long dueVocabCount,
            List<PartStatDto> partStats,
            List<Integer> weakestParts,
            List<ScoreTrendPointDto> scoreTrend,
            List<ExamDtos.AttemptSummaryDto> recentAttempts
    ) {}
}
