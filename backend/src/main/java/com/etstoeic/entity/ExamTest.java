package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "exam_tests")
public class ExamTest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "collection_id", nullable = false)
    private TestCollection collection;

    @Column(nullable = false)
    private Integer year;

    @Column(name = "test_number", nullable = false)
    private Integer testNumber;

    @Column(nullable = false, unique = true, length = 120)
    private String slug;

    @Column(nullable = false, length = 180)
    private String title;

    @Column(name = "audio_full_url", length = 500)
    private String audioFullUrl;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "audio_part_urls", columnDefinition = "jsonb", nullable = false)
    private Map<String, String> audioPartUrls = new HashMap<>();

    @Column(name = "has_audio", nullable = false)
    private boolean hasAudio = false;

    @Column(name = "has_question_audio", nullable = false)
    private boolean hasQuestionAudio = false;

    @Column(name = "has_dictation", nullable = false)
    private boolean hasDictation = false;

    @Column(name = "dictation_segment_count", nullable = false)
    private Integer dictationSegmentCount = 0;

    @Column(name = "total_questions", nullable = false)
    private Integer totalQuestions = 200;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes = 120;

    @Column(nullable = false)
    private boolean published = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void onUpdate() { this.updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public TestCollection getCollection() { return collection; }
    public void setCollection(TestCollection collection) { this.collection = collection; }
    public Integer getYear() { return year; }
    public void setYear(Integer year) { this.year = year; }
    public Integer getTestNumber() { return testNumber; }
    public void setTestNumber(Integer testNumber) { this.testNumber = testNumber; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getAudioFullUrl() { return audioFullUrl; }
    public void setAudioFullUrl(String audioFullUrl) { this.audioFullUrl = audioFullUrl; }
    public Map<String, String> getAudioPartUrls() { return audioPartUrls; }
    public void setAudioPartUrls(Map<String, String> audioPartUrls) { this.audioPartUrls = audioPartUrls != null ? audioPartUrls : new HashMap<>(); }
    public boolean isHasAudio() { return hasAudio; }
    public void setHasAudio(boolean hasAudio) { this.hasAudio = hasAudio; }
    public boolean isHasQuestionAudio() { return hasQuestionAudio; }
    public void setHasQuestionAudio(boolean hasQuestionAudio) { this.hasQuestionAudio = hasQuestionAudio; }
    public boolean isHasDictation() { return hasDictation; }
    public void setHasDictation(boolean hasDictation) { this.hasDictation = hasDictation; }
    public Integer getDictationSegmentCount() { return dictationSegmentCount; }
    public void setDictationSegmentCount(Integer dictationSegmentCount) { this.dictationSegmentCount = dictationSegmentCount; }
    public Integer getTotalQuestions() { return totalQuestions; }
    public void setTotalQuestions(Integer totalQuestions) { this.totalQuestions = totalQuestions; }
    public Integer getDurationMinutes() { return durationMinutes; }
    public void setDurationMinutes(Integer durationMinutes) { this.durationMinutes = durationMinutes; }
    public boolean isPublished() { return published; }
    public void setPublished(boolean published) { this.published = published; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
