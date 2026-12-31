package com.etstoeic.repository;

import com.etstoeic.entity.UserVocab;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface UserVocabRepository extends JpaRepository<UserVocab, Long> {
    List<UserVocab> findByUserIdOrderByCreatedAtDesc(Long userId);
    Page<UserVocab> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);
    List<UserVocab> findByUserIdAndNextReviewAtLessThanEqualOrderByNextReviewAtAsc(Long userId, Instant now);
    List<UserVocab> findByUserIdAndNextReviewAtLessThanEqualOrderByNextReviewAtAsc(Long userId, Instant now, Pageable pageable);
    Optional<UserVocab> findByUserIdAndWordIgnoreCase(Long userId, String word);
    long countByUserId(Long userId);
    long countByUserIdAndNextReviewAtLessThanEqual(Long userId, Instant now);
    long countByUserIdAndRepetitionsGreaterThanEqualAndIntervalDaysGreaterThanEqual(Long userId, int repetitions, int intervalDays);

    @Query("SELECT LOWER(u.word) FROM UserVocab u WHERE u.userId = :userId")
    Set<String> findLowerWordsByUserId(@Param("userId") Long userId);

    @Query("SELECT LOWER(u.word) FROM UserVocab u WHERE u.userId = :userId AND LOWER(u.word) IN :words")
    Set<String> findLowerWordsByUserIdAndWordIn(@Param("userId") Long userId, @Param("words") Collection<String> words);

    @Modifying
    @Query("DELETE FROM UserVocab u WHERE u.userId = :userId")
    int deleteAllByUserId(@Param("userId") Long userId);
}
