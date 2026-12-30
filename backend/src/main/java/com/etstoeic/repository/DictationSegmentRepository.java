package com.etstoeic.repository;

import com.etstoeic.entity.DictationSegment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface DictationSegmentRepository extends JpaRepository<DictationSegment, Long> {
    List<DictationSegment> findByTestIdOrderByPartNumberAscQuestionStartAscSegmentIndexAsc(Long testId);
    List<DictationSegment> findByTestIdAndPartNumberOrderByQuestionStartAscSegmentIndexAsc(Long testId, Integer partNumber);
    long countByTestId(Long testId);

    @Query("SELECT d.testId, COUNT(d.id) FROM DictationSegment d GROUP BY d.testId")
    List<Object[]> countGroupedByTestId();
}
