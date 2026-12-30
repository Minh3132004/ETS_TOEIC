package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "dictation_segments")
public class DictationSegment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "test_id", nullable = false)
    private Long testId;

    @Column(name = "part_number", nullable = false)
    private Integer partNumber;

    @Column(name = "question_start", nullable = false)
    private Integer questionStart;

    @Column(name = "question_end", nullable = false)
    private Integer questionEnd;

    @Column(name = "segment_index", nullable = false)
    private Integer segmentIndex;

    @Column(length = 30)
    private String label;

    @Column(name = "text_en", columnDefinition = "TEXT", nullable = false)
    private String textEn;

    @Column(name = "text_vi", columnDefinition = "TEXT")
    private String textVi;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "blanks_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, Object>> blanks = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "vocab_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, String>> vocab = new ArrayList<>();

    @Column(name = "audio_url", length = 500)
    private String audioUrl;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getTestId() { return testId; }
    public void setTestId(Long testId) { this.testId = testId; }
    public Integer getPartNumber() { return partNumber; }
    public void setPartNumber(Integer partNumber) { this.partNumber = partNumber; }
    public Integer getQuestionStart() { return questionStart; }
    public void setQuestionStart(Integer questionStart) { this.questionStart = questionStart; }
    public Integer getQuestionEnd() { return questionEnd; }
    public void setQuestionEnd(Integer questionEnd) { this.questionEnd = questionEnd; }
    public Integer getSegmentIndex() { return segmentIndex; }
    public void setSegmentIndex(Integer segmentIndex) { this.segmentIndex = segmentIndex; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getTextEn() { return textEn; }
    public void setTextEn(String textEn) { this.textEn = textEn; }
    public String getTextVi() { return textVi; }
    public void setTextVi(String textVi) { this.textVi = textVi; }
    public List<Map<String, Object>> getBlanks() { return blanks; }
    public void setBlanks(List<Map<String, Object>> blanks) { this.blanks = blanks != null ? blanks : new ArrayList<>(); }
    public List<Map<String, String>> getVocab() { return vocab; }
    public void setVocab(List<Map<String, String>> vocab) { this.vocab = vocab != null ? vocab : new ArrayList<>(); }
    public String getAudioUrl() { return audioUrl; }
    public void setAudioUrl(String audioUrl) { this.audioUrl = audioUrl; }
}
