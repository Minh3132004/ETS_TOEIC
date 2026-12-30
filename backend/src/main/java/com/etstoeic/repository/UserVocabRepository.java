package com.etstoeic.repository;

import com.etstoeic.entity.UserVocab;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface UserVocabRepository extends JpaRepository<UserVocab, Long> {
    List<UserVocab> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<UserVocab> findByUserIdAndNextReviewAtLessThanEqualOrderByNextReviewAtAsc(Long userId, Instant now);
    Optional<UserVocab> findByUserIdAndWordIgnoreCase(Long userId, String word);
    long countByUserId(Long userId);
    long countByUserIdAndNextReviewAtLessThanEqual(Long userId, Instant now);
}
