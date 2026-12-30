package com.etstoeic.dto;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ExamDtos {
    private ExamDtos() {}

    public record CollectionDto(
            Long id,
            Integer year,
            String title,
            String description,
            long testCount,
            long audioReadyCount
    ) {}

    public record TestSummaryDto(
            Long id,
            Integer year,
            Integer testNumber,
            String slug,
            String title,
            String audioFullUrl,
            Map<String, String> audioPartUrls,
            boolean hasAudio,
            boolean hasQuestionAudio,
            boolean hasDictation,
            Integer dictationSegmentCount,
            Integer totalQuestions,
            Integer durationMinutes,
            boolean published,
            Integer bestScore,
            long attemptCount
    ) {}

    public record GroupExamDto(
            Long id,
            Integer partNumber,
            Integer questionStart,
            Integer questionEnd,
            String instruction,
            String passageEn,
            String imageUrl,
            String audioUrl
    ) {}

    public record QuestionExamDto(
            Long id,
            Long groupId,
            Integer questionNumber,
            Integer partNumber,
            String questionText,
            Map<String, String> options,
            String imageUrl,
            String audioUrl
    ) {}

    public record TestPaperDto(
            TestSummaryDto test,
            List<GroupExamDto> groups,
            List<QuestionExamDto> questions
    ) {}

    public record StartAttemptRequest(
            @NotNull Long testId,
            String mode,
            List<Integer> selectedParts,
            Integer timeLimitSeconds,
            String guestToken
    ) {}

    public record AnswerDraftItem(
            @NotNull Integer questionNumber,
            String selectedAnswer,
            Boolean flagged,
            String note
    ) {}

    public record SaveDraftRequest(
            Integer elapsedSeconds,
            List<AnswerDraftItem> answers,
            Map<String, Object> highlights,
            String guestToken
    ) {}

    public record SubmitAttemptRequest(
            Integer elapsedSeconds,
            List<AnswerDraftItem> answers,
            Map<String, Object> highlights,
            String guestToken
    ) {}

    public record AttemptSessionDto(
            Long attemptId,
            String guestToken,
            String mode,
            List<Integer> selectedParts,
            Integer timeLimitSeconds,
            Integer elapsedSeconds,
            String status,
            TestPaperDto paper,
            Map<Integer, String> savedAnswers,
            List<Integer> flaggedQuestions,
            Map<Integer, String> notes,
            Map<String, Object> highlights,
            Instant startedAt
    ) {}

    public record AttemptSummaryDto(
            Long id,
            Long testId,
            String testSlug,
            String testTitle,
            Integer testYear,
            String mode,
            List<Integer> selectedParts,
            String status,
            Integer elapsedSeconds,
            Integer listeningCorrect,
            Integer readingCorrect,
            Integer totalCorrect,
            Integer totalAnswered,
            Integer totalQuestions,
            Integer listeningScore,
            Integer readingScore,
            Integer totalScore,
            Map<String, Map<String, Integer>> partBreakdown,
            Instant startedAt,
            Instant submittedAt
    ) {}

    public record GroupReviewDto(
            Long id,
            Integer partNumber,
            Integer questionStart,
            Integer questionEnd,
            String instruction,
            String passageEn,
            String passageVi,
            String imageUrl,
            String audioUrl
    ) {}

    public record QuestionReviewDto(
            Long id,
            Long groupId,
            Integer questionNumber,
            Integer partNumber,
            String questionText,
            String questionTextVi,
            String transcriptQuestionEn,
            Map<String, String> options,
            Map<String, String> transcriptOptionsEn,
            Map<String, String> optionsVi,
            String correctAnswer,
            String selectedAnswer,
            Boolean isCorrect,
            boolean flagged,
            String note,
            String explanationVi,
            String imageUrl,
            String audioUrl,
            List<VocabDtos.VocabEntryDto> vocab
    ) {}

    public record AttemptReviewDto(
            AttemptSummaryDto attempt,
            TestSummaryDto test,
            List<GroupReviewDto> groups,
            List<QuestionReviewDto> questions
    ) {}
}
