package com.etstoeic.repository;

import com.etstoeic.entity.QuestionGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QuestionGroupRepository extends JpaRepository<QuestionGroup, Long> {
    List<QuestionGroup> findByTestIdOrderByQuestionStartAsc(Long testId);
    List<QuestionGroup> findByTestIdAndPartNumberInOrderByQuestionStartAsc(Long testId, List<Integer> parts);

    @Query("SELECT g.questionStart, g.imageUrl FROM QuestionGroup g WHERE g.testId = :testId AND g.partNumber IN (3, 4) AND g.imageUrl IS NOT NULL AND g.imageUrl <> ''")
    List<Object[]> findPart34ImageUrlsByTestId(@Param("testId") Long testId);
}
