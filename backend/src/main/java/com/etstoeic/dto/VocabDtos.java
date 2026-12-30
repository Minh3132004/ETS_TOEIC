package com.etstoeic.dto;

import jakarta.validation.constraints.*;
import java.time.Instant;

public final class VocabDtos {
    private VocabDtos() {}

    public record VocabEntryDto(
            Long id,
            Long testId,
            Integer partNumber,
            Integer questionNumber,
            String word,
            String partOfSpeech,
            String cefrLevel,
            String ipaUs,
            String ipaUk,
            String meaningVi,
            String exampleEn,
            String exampleVi,
            String collocations,
            String synonyms,
            String antonyms,
            String wordFamily,
            String toeicTip,
            boolean savedByUser
    ) {}

    public record SaveUserVocabRequest(
            Long vocabEntryId,
            @NotBlank(message = "Từ vựng không được để trống")
            String word,
            String partOfSpeech,
            String cefrLevel,
            String ipaUs,
            String ipaUk,
            @NotBlank(message = "Nghĩa tiếng Việt không được để trống")
            String meaningVi,
            String exampleEn,
            String exampleVi,
            String collocations,
            String synonyms,
            String antonyms,
            String wordFamily,
            String toeicTip,
            String personalNote
    ) {}

    public record UserVocabDto(
            Long id,
            Long vocabEntryId,
            String word,
            String partOfSpeech,
            String cefrLevel,
            String ipaUs,
            String ipaUk,
            String meaningVi,
            String exampleEn,
            String exampleVi,
            String collocations,
            String synonyms,
            String antonyms,
            String wordFamily,
            String toeicTip,
            String personalNote,
            Integer repetitions,
            Integer intervalDays,
            Double easeFactor,
            Instant nextReviewAt,
            Instant lastReviewedAt,
            Instant createdAt
    ) {}

    public record FlashcardReviewRequest(
            @NotNull @Min(1) @Max(5)
            Integer quality
    ) {}

    public record VocabStatsDto(
            long totalSaved,
            long dueNow,
            long mastered,
            long dictionaryTotal
    ) {}
}
