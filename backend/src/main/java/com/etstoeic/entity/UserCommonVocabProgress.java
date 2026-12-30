package com.etstoeic.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "user_common_vocab_progress")
public class UserCommonVocabProgress {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "common_vocab_id", nullable = false)
    private Long commonVocabId;

    @Column(nullable = false)
    private boolean mastered = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void onUpdate() { this.updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getCommonVocabId() { return commonVocabId; }
    public void setCommonVocabId(Long commonVocabId) { this.commonVocabId = commonVocabId; }
    public boolean isMastered() { return mastered; }
    public void setMastered(boolean mastered) { this.mastered = mastered; }
    public Instant getUpdatedAt() { return updatedAt; }
}
