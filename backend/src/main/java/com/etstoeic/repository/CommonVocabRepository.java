package com.etstoeic.repository;

import com.etstoeic.entity.CommonVocab;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CommonVocabRepository extends JpaRepository<CommonVocab, Long> {
    List<CommonVocab> findAllByOrderByRankOrderAsc();
    List<CommonVocab> findByUnitNumberOrderByRankOrderAsc(Integer unitNumber);
}
