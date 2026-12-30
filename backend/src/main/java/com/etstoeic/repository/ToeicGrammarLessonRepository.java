package com.etstoeic.repository;

import com.etstoeic.entity.ToeicGrammarLesson;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ToeicGrammarLessonRepository extends JpaRepository<ToeicGrammarLesson, Long> {
    List<ToeicGrammarLesson> findAllByOrderByGlobalOrderAsc();
    Optional<ToeicGrammarLesson> findBySlug(String slug);
}
