package com.etstoeic.repository;

import com.etstoeic.entity.Question;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuestionRepository extends JpaRepository<Question, Long> {
    List<Question> findByTestIdOrderByQuestionNumberAsc(Long testId);
    List<Question> findByTestIdAndPartNumberInOrderByQuestionNumberAsc(Long testId, List<Integer> parts);
}
