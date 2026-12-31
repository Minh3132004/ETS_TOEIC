package com.etstoeic.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;

public final class AdminDtos {
    private AdminDtos() {}

    public record YearCoverageDto(
            Integer year,
            long totalTests,
            long testsWithAudio
    ) {}

    public record AdminOverviewDto(
            long totalUsers,
            long totalTests,
            long testsWithAudio,
            long testsWithQuestionAudio,
            long testsWithDictation,
            long totalDictationSegments,
            boolean r2Enabled,
            String r2PublicUrl,
            long totalQuestions,
            long totalVocabEntries,
            long totalSubmittedAttempts,
            List<YearCoverageDto> coverageByYear
    ) {}

    public record UpdateTestRequest(
            String title,
            Integer durationMinutes,
            Boolean published
    ) {}

    public record UpdateQuestionRequest(
            String questionText,
            String questionTextVi,
            Map<String, String> options,
            Map<String, String> optionsVi,
            String correctAnswer,
            String explanationVi
    ) {}

    public record AdminQuestionDto(
            Long id,
            Long testId,
            Integer questionNumber,
            Integer partNumber,
            String questionText,
            String questionTextVi,
            Map<String, String> options,
            Map<String, String> optionsVi,
            String correctAnswer,
            String explanationVi
    ) {}

    public record UpdateUserRequest(
            @NotBlank String role,
            boolean enabled
    ) {}
}
