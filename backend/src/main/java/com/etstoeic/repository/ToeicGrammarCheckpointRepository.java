package com.etstoeic.repository;

import com.etstoeic.entity.ToeicGrammarCheckpoint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ToeicGrammarCheckpointRepository extends JpaRepository<ToeicGrammarCheckpoint, Long> {
    record RoadmapCheckpointSummaryRow(
            Long id,
            String stageKey,
            Integer stageOrder,
            String targetBand,
            String title,
            Integer passScore,
            Integer totalQuestions
    ) {}

    List<ToeicGrammarCheckpoint> findAllByOrderByStageOrderAsc();

    @Query("""
        SELECT new com.etstoeic.repository.ToeicGrammarCheckpointRepository$RoadmapCheckpointSummaryRow(
            c.id, c.stageKey, c.stageOrder, c.targetBand, c.title, c.passScore, c.totalQuestions
        )
        FROM ToeicGrammarCheckpoint c
        ORDER BY c.stageOrder ASC
    """)
    List<RoadmapCheckpointSummaryRow> findAllSummariesOrderByStageOrderAsc();

    Optional<ToeicGrammarCheckpoint> findByStageKey(String stageKey);
}
