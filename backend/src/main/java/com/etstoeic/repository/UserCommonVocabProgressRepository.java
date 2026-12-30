package com.etstoeic.repository;

import com.etstoeic.entity.UserCommonVocabProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserCommonVocabProgressRepository extends JpaRepository<UserCommonVocabProgress, Long> {
    List<UserCommonVocabProgress> findByUserIdAndMasteredTrue(Long userId);
    Optional<UserCommonVocabProgress> findByUserIdAndCommonVocabId(Long userId, Long commonVocabId);
}
