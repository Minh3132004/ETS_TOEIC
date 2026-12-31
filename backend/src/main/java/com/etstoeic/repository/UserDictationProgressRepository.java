package com.etstoeic.repository;

import com.etstoeic.entity.UserDictationProgress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserDictationProgressRepository extends JpaRepository<UserDictationProgress, Long> {
    List<UserDictationProgress> findByUserIdAndSegmentIdIn(Long userId, Collection<Long> segmentIds);
    List<UserDictationProgress> findByGuestTokenAndUserIdIsNullAndSegmentIdIn(String guestToken, Collection<Long> segmentIds);
    List<UserDictationProgress> findByUserIdAndCompletedTrue(Long userId);
    List<UserDictationProgress> findByGuestTokenAndUserIdIsNullAndCompletedTrue(String guestToken);
    Optional<UserDictationProgress> findByUserIdAndSegmentIdAndMode(Long userId, Long segmentId, String mode);
    Optional<UserDictationProgress> findByGuestTokenAndUserIdIsNullAndSegmentIdAndMode(String guestToken, Long segmentId, String mode);

    @Query("""
            SELECT s.testId, p.mode, COUNT(p.id)
            FROM UserDictationProgress p
            JOIN DictationSegment s ON s.id = p.segmentId
            WHERE p.userId = :userId AND p.completed = true
            GROUP BY s.testId, p.mode
            """)
    List<Object[]> countCompletedByUserGrouped(@Param("userId") Long userId);

    @Query("""
            SELECT s.testId, p.mode, COUNT(p.id)
            FROM UserDictationProgress p
            JOIN DictationSegment s ON s.id = p.segmentId
            WHERE p.guestToken = :guestToken AND p.userId IS NULL AND p.completed = true
            GROUP BY s.testId, p.mode
            """)
    List<Object[]> countCompletedByGuestGrouped(@Param("guestToken") String guestToken);
}
