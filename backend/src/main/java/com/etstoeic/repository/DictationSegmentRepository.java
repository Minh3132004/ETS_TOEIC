package com.etstoeic.repository;

import com.etstoeic.entity.DictationSegment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DictationSegmentRepository extends JpaRepository<DictationSegment, Long> {
    List<DictationSegment> findByTestIdOrderByPartNumberAscQuestionStartAscSegmentIndexAsc(Long testId);
    List<DictationSegment> findByTestIdAndPartNumberOrderByQuestionStartAscSegmentIndexAsc(Long testId, Integer partNumber);
    long countByTestId(Long testId);

    @Query("SELECT d.testId, COUNT(d.id) FROM DictationSegment d GROUP BY d.testId")
    List<Object[]> countGroupedByTestId();

    @Query("SELECT d.partNumber, COUNT(d.id) FROM DictationSegment d WHERE d.testId = :testId GROUP BY d.partNumber")
    List<Object[]> countGroupedByPartForTest(@Param("testId") Long testId);
}
