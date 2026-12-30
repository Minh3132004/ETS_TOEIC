package com.etstoeic.repository;

import com.etstoeic.entity.UserTopicVocabProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserTopicVocabProgressRepository extends JpaRepository<UserTopicVocabProgress, Long> {
    List<UserTopicVocabProgress> findByUserIdAndMasteredTrue(Long userId);
    List<UserTopicVocabProgress> findByGuestTokenAndUserIdIsNullAndMasteredTrue(String guestToken);
    Optional<UserTopicVocabProgress> findByUserIdAndTopicVocabId(Long userId, Long topicVocabId);
    Optional<UserTopicVocabProgress> findByGuestTokenAndUserIdIsNullAndTopicVocabId(String guestToken, Long topicVocabId);
}
