package com.etstoeic.repository;

import com.etstoeic.entity.Question;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QuestionRepository extends JpaRepository<Question, Long> {
    List<Question> findByTestIdOrderByQuestionNumberAsc(Long testId);
    List<Question> findByTestIdAndPartNumberInOrderByQuestionNumberAsc(Long testId, List<Integer> parts);

    @Query("SELECT q.questionNumber, q.id FROM Question q WHERE q.testId = :testId")
    List<Object[]> findQuestionNumberAndIdByTestId(@Param("testId") Long testId);

    @Query("SELECT q.questionNumber, q.imageUrl FROM Question q WHERE q.testId = :testId AND q.partNumber = 1 AND q.imageUrl IS NOT NULL AND q.imageUrl <> ''")
    List<Object[]> findPart1ImageUrlsByTestId(@Param("testId") Long testId);
}
