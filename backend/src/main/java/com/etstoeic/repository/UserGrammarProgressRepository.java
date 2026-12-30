package com.etstoeic.repository;

import com.etstoeic.entity.UserGrammarProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserGrammarProgressRepository extends JpaRepository<UserGrammarProgress, Long> {
    List<UserGrammarProgress> findByUserId(Long userId);
    List<UserGrammarProgress> findByGuestTokenAndUserIdIsNull(String guestToken);
    Optional<UserGrammarProgress> findByUserIdAndLessonId(Long userId, Long lessonId);
    Optional<UserGrammarProgress> findByGuestTokenAndUserIdIsNullAndLessonId(String guestToken, Long lessonId);
}
