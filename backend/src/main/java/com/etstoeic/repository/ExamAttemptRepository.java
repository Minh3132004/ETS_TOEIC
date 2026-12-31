package com.etstoeic.repository;

import com.etstoeic.entity.ExamAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ExamAttemptRepository extends JpaRepository<ExamAttempt, Long> {
    List<ExamAttempt> findByUserIdOrderByStartedAtDesc(Long userId);
    List<ExamAttempt> findByGuestTokenAndUserIdIsNullOrderByStartedAtDesc(String guestToken);
    List<ExamAttempt> findByUserIdAndStatusOrderBySubmittedAtAsc(Long userId, String status);
    List<ExamAttempt> findByGuestTokenAndUserIdIsNullAndStatusOrderBySubmittedAtAsc(String guestToken, String status);
    long countByStatus(String status);

    @Query("""
        SELECT a.testId,
               MAX(CASE WHEN a.mode = 'FULL_TEST' AND a.totalScore > 0 THEN a.totalScore ELSE NULL END),
               COUNT(a.id)
        FROM ExamAttempt a
        WHERE a.userId = :userId AND a.status = 'SUBMITTED'
        GROUP BY a.testId
    """)
    List<Object[]> findSubmittedStatsByUserId(@Param("userId") Long userId);

    @Query("""
        SELECT a.testId,
               MAX(CASE WHEN a.mode = 'FULL_TEST' AND a.totalScore > 0 THEN a.totalScore ELSE NULL END),
               COUNT(a.id)
        FROM ExamAttempt a
        WHERE a.userId IS NULL AND a.guestToken = :guestToken AND a.status = 'SUBMITTED'
        GROUP BY a.testId
    """)
    List<Object[]> findSubmittedStatsByGuestToken(@Param("guestToken") String guestToken);
}
