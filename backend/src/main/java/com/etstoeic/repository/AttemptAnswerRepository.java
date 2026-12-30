package com.etstoeic.repository;

import com.etstoeic.entity.AttemptAnswer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AttemptAnswerRepository extends JpaRepository<AttemptAnswer, Long> {
    List<AttemptAnswer> findByAttemptIdOrderByQuestionNumberAsc(Long attemptId);
}
