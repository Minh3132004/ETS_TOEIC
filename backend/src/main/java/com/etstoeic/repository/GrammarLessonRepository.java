package com.etstoeic.repository;

import com.etstoeic.entity.GrammarLesson;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GrammarLessonRepository extends JpaRepository<GrammarLesson, Long> {
    List<GrammarLesson> findAllByOrderByGlobalOrderAsc();
    Optional<GrammarLesson> findBySlug(String slug);
}
