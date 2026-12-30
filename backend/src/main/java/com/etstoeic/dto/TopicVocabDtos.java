package com.etstoeic.dto;

import java.util.List;

public final class TopicVocabDtos {
    private TopicVocabDtos() {}

    public record TopicSummaryDto(
            String topicId,
            int topicOrder,
            String titleVi,
            String titleEn,
            int total,
            long mastered
    ) {}

    public record TopicVocabItemDto(
            Long id,
            String sourceId,
            int sortOrder,
            String word,
            String ipa,
            String partOfSpeech,
            String meaningVi,
            String topicId,
            String topicTitleVi,
            String topicTitleEn,
            String targetBand,
            String cefrLevel,
            List<String> examples,
            String mnemonicTip,
            String paraphrasePair,
            boolean mastered,
            boolean savedToFlashcards
    ) {}

    public record TopicVocabOverviewDto(
            int totalCount,
            int masteredCount,
            List<TopicSummaryDto> topics,
            List<TopicVocabItemDto> items
    ) {}
}
