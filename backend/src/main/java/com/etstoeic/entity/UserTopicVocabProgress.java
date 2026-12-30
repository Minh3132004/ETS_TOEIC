package com.etstoeic.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "user_topic_vocab_progress")
public class UserTopicVocabProgress {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "guest_token", length = 100)
    private String guestToken;

    @Column(name = "topic_vocab_id", nullable = false)
    private Long topicVocabId;

    @Column(nullable = false)
    private boolean mastered = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getGuestToken() { return guestToken; }
    public void setGuestToken(String guestToken) { this.guestToken = guestToken; }
    public Long getTopicVocabId() { return topicVocabId; }
    public void setTopicVocabId(Long topicVocabId) { this.topicVocabId = topicVocabId; }
    public boolean isMastered() { return mastered; }
    public void setMastered(boolean mastered) { this.mastered = mastered; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
