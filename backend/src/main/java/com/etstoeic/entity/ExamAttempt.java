package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "exam_attempts")
public class ExamAttempt {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "guest_token", length = 100)
    private String guestToken;

    @Column(name = "test_id", nullable = false)
    private Long testId;

    @Column(nullable = false, length = 20)
    private String mode = "FULL_TEST";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "selected_parts_json", columnDefinition = "jsonb", nullable = false)
    private List<Integer> selectedParts = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6, 7));

    @Column(name = "time_limit_seconds", nullable = false)
    private Integer timeLimitSeconds = 7200;

    @Column(name = "elapsed_seconds", nullable = false)
    private Integer elapsedSeconds = 0;

    @Column(nullable = false, length = 20)
    private String status = "IN_PROGRESS";

    @Column(name = "listening_correct", nullable = false)
    private Integer listeningCorrect = 0;

    @Column(name = "reading_correct", nullable = false)
    private Integer readingCorrect = 0;

    @Column(name = "total_correct", nullable = false)
    private Integer totalCorrect = 0;

    @Column(name = "total_answered", nullable = false)
    private Integer totalAnswered = 0;

    @Column(name = "total_questions", nullable = false)
    private Integer totalQuestions = 200;

    @Column(name = "listening_score", nullable = false)
    private Integer listeningScore = 0;

    @Column(name = "reading_score", nullable = false)
    private Integer readingScore = 0;

    @Column(name = "total_score", nullable = false)
    private Integer totalScore = 0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "part_breakdown_json", columnDefinition = "jsonb", nullable = false)
    private Map<String, Map<String, Integer>> partBreakdown = new HashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "highlights_json", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> highlights = new HashMap<>();

    @Column(name = "started_at", nullable = false, updatable = false)
    private Instant startedAt = Instant.now();

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void onUpdate() { this.updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getGuestToken() { return guestToken; }
    public void setGuestToken(String guestToken) { this.guestToken = guestToken; }
    public Long getTestId() { return testId; }
    public void setTestId(Long testId) { this.testId = testId; }
    public String getMode() { return mode; }
    public void setMode(String mode) { this.mode = mode; }
    public List<Integer> getSelectedParts() { return selectedParts; }
    public void setSelectedParts(List<Integer> selectedParts) { this.selectedParts = selectedParts; }
    public Integer getTimeLimitSeconds() { return timeLimitSeconds; }
    public void setTimeLimitSeconds(Integer timeLimitSeconds) { this.timeLimitSeconds = timeLimitSeconds; }
    public Integer getElapsedSeconds() { return elapsedSeconds; }
    public void setElapsedSeconds(Integer elapsedSeconds) { this.elapsedSeconds = elapsedSeconds; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Integer getListeningCorrect() { return listeningCorrect; }
    public void setListeningCorrect(Integer listeningCorrect) { this.listeningCorrect = listeningCorrect; }
    public Integer getReadingCorrect() { return readingCorrect; }
    public void setReadingCorrect(Integer readingCorrect) { this.readingCorrect = readingCorrect; }
    public Integer getTotalCorrect() { return totalCorrect; }
    public void setTotalCorrect(Integer totalCorrect) { this.totalCorrect = totalCorrect; }
    public Integer getTotalAnswered() { return totalAnswered; }
    public void setTotalAnswered(Integer totalAnswered) { this.totalAnswered = totalAnswered; }
    public Integer getTotalQuestions() { return totalQuestions; }
    public void setTotalQuestions(Integer totalQuestions) { this.totalQuestions = totalQuestions; }
    public Integer getListeningScore() { return listeningScore; }
    public void setListeningScore(Integer listeningScore) { this.listeningScore = listeningScore; }
    public Integer getReadingScore() { return readingScore; }
    public void setReadingScore(Integer readingScore) { this.readingScore = readingScore; }
    public Integer getTotalScore() { return totalScore; }
    public void setTotalScore(Integer totalScore) { this.totalScore = totalScore; }
    public Map<String, Map<String, Integer>> getPartBreakdown() { return partBreakdown; }
    public void setPartBreakdown(Map<String, Map<String, Integer>> partBreakdown) { this.partBreakdown = partBreakdown != null ? partBreakdown : new HashMap<>(); }
    public Map<String, Object> getHighlights() { return highlights; }
    public void setHighlights(Map<String, Object> highlights) { this.highlights = highlights != null ? highlights : new HashMap<>(); }
    public Instant getStartedAt() { return startedAt; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
