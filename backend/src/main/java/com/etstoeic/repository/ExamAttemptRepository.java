package com.etstoeic.repository;

import com.etstoeic.entity.ExamAttempt;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ExamAttemptRepository extends JpaRepository<ExamAttempt, Long> {
    List<ExamAttempt> findByUserIdOrderByStartedAtDesc(Long userId);
    List<ExamAttempt> findByGuestTokenOrderByStartedAtDesc(String guestToken);
    List<ExamAttempt> findByUserIdAndStatusOrderBySubmittedAtAsc(Long userId, String status);
    List<ExamAttempt> findByGuestTokenAndStatusOrderBySubmittedAtAsc(String guestToken, String status);
    long countByStatus(String status);
}
