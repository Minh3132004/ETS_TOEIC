package com.etstoeic.repository;

import com.etstoeic.entity.TopicVocab;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TopicVocabRepository extends JpaRepository<TopicVocab, Long> {
    List<TopicVocab> findAllByOrderByTopicOrderAscSortOrderAsc();
    Optional<TopicVocab> findBySourceId(String sourceId);
    boolean existsByCefrLevelIsNullOrCefrLevel(String empty);
}
