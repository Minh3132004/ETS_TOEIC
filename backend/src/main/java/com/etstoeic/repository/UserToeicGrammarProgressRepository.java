package com.etstoeic.repository;

import com.etstoeic.entity.UserToeicGrammarProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserToeicGrammarProgressRepository extends JpaRepository<UserToeicGrammarProgress, Long> {
    List<UserToeicGrammarProgress> findByUserId(Long userId);
    List<UserToeicGrammarProgress> findByGuestTokenAndUserIdIsNull(String guestToken);
    Optional<UserToeicGrammarProgress> findByUserIdAndItemTypeAndItemKey(Long userId, String itemType, String itemKey);
    Optional<UserToeicGrammarProgress> findByGuestTokenAndUserIdIsNullAndItemTypeAndItemKey(String guestToken, String itemType, String itemKey);
}
