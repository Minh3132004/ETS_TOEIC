package com.etstoeic.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;

public final class DictationDtos {
    private DictationDtos() {}

    public record DictationTestSummaryDto(
            Long testId,
            Integer year,
            Integer testNumber,
            String slug,
            String title,
            int totalSegments,
            int completedFillBlank,
            int completedFullTyping
    ) {}

    public record DictationSegmentDto(
            Long id,
            Integer partNumber,
            Integer questionStart,
            Integer questionEnd,
            Integer segmentIndex,
            String label,
            String textEn,
            String textVi,
            List<Map<String, Object>> blanks,
            List<Map<String, String>> vocab,
            String audioUrl,
            String imageUrl,
            boolean completedFillBlank,
            int accuracyFillBlank,
            boolean completedFullTyping,
            int accuracyFullTyping
    ) {}

    public record DictationTestDetailDto(
            Long testId,
            Integer year,
            Integer testNumber,
            String slug,
            String title,
            Map<Integer, Integer> partSegmentCounts,
            List<DictationSegmentDto> segments
    ) {}

    public record SaveDictationProgressRequest(
            @NotNull Long segmentId,
            @NotNull String mode,
            boolean completed,
            int accuracyPercent,
            String lastAnswer
    ) {}

    public record DictationProgressResultDto(
            Long segmentId,
            String mode,
            boolean completed,
            int accuracyPercent,
            int attempts
    ) {}
}
