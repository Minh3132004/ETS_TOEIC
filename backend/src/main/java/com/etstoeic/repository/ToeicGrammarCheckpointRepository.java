package com.etstoeic.repository;

import com.etstoeic.entity.ToeicGrammarCheckpoint;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ToeicGrammarCheckpointRepository extends JpaRepository<ToeicGrammarCheckpoint, Long> {
    List<ToeicGrammarCheckpoint> findAllByOrderByStageOrderAsc();
    Optional<ToeicGrammarCheckpoint> findByStageKey(String stageKey);
}
