package com.etstoeic.repository;

import com.etstoeic.entity.TopicVocab;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface TopicVocabRepository extends JpaRepository<TopicVocab, Long> {
    record TopicVocabMetaRow(
            Long id,
            String topicId,
            Integer topicOrder,
            String topicTitleVi,
            String topicTitleEn
    ) {}

    List<TopicVocab> findAllByOrderByTopicOrderAscSortOrderAsc();
    List<TopicVocab> findByTopicIdIgnoreCaseOrderBySortOrderAsc(String topicId);

    @Query("""
        SELECT new com.etstoeic.repository.TopicVocabRepository$TopicVocabMetaRow(
            tv.id, tv.topicId, tv.topicOrder, tv.topicTitleVi, tv.topicTitleEn
        )
        FROM TopicVocab tv
        ORDER BY tv.topicOrder ASC, tv.sortOrder ASC
    """)
    List<TopicVocabMetaRow> findAllMetaOrderByTopicOrderAscSortOrderAsc();

    Optional<TopicVocab> findBySourceId(String sourceId);
    boolean existsByCefrLevelIsNullOrCefrLevel(String empty);
}
