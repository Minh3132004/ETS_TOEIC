package com.etstoeic.repository;

import com.etstoeic.entity.QuestionGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuestionGroupRepository extends JpaRepository<QuestionGroup, Long> {
    List<QuestionGroup> findByTestIdOrderByQuestionStartAsc(Long testId);
    List<QuestionGroup> findByTestIdAndPartNumberInOrderByQuestionStartAsc(Long testId, List<Integer> parts);
}
