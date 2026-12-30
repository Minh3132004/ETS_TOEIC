package com.etstoeic.repository;

import com.etstoeic.entity.ExamTest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExamTestRepository extends JpaRepository<ExamTest, Long> {
    List<ExamTest> findAllByPublishedTrueOrderByYearDescTestNumberAsc();
    List<ExamTest> findAllByOrderByYearDescTestNumberAsc();
    List<ExamTest> findAllByYearAndPublishedTrueOrderByTestNumberAsc(Integer year);
    Optional<ExamTest> findBySlug(String slug);
    long countByHasAudioTrue();
}
