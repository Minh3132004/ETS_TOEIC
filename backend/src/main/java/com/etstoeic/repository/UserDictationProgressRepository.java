package com.etstoeic.repository;

import com.etstoeic.entity.UserDictationProgress;
import org.springframework.data.jpa.repository.JpaRepository;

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
}
