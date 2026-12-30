package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "questions")
public class Question {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "test_id", nullable = false)
    private Long testId;

    @Column(name = "group_id")
    private Long groupId;

    @Column(name = "question_number", nullable = false)
    private Integer questionNumber;

    @Column(name = "part_number", nullable = false)
    private Integer partNumber;

    @Column(name = "question_text", columnDefinition = "TEXT")
    private String questionText;

    @Column(name = "question_text_vi", columnDefinition = "TEXT")
    private String questionTextVi;

    @Column(name = "transcript_question_en", columnDefinition = "TEXT")
    private String transcriptQuestionEn;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "options_json", columnDefinition = "jsonb", nullable = false)
    private Map<String, String> options = new HashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "transcript_options_en", columnDefinition = "jsonb", nullable = false)
    private Map<String, String> transcriptOptionsEn = new HashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "options_vi_json", columnDefinition = "jsonb", nullable = false)
    private Map<String, String> optionsVi = new HashMap<>();

    @Column(name = "correct_answer", nullable = false, length = 1)
    private String correctAnswer;

    @Column(name = "explanation_vi", columnDefinition = "TEXT")
    private String explanationVi;

    @Column(name = "image_url", length = 500)
    private String imageUrl;

    @Column(name = "audio_url", length = 500)
    private String audioUrl;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getTestId() { return testId; }
    public void setTestId(Long testId) { this.testId = testId; }
    public Long getGroupId() { return groupId; }
    public void setGroupId(Long groupId) { this.groupId = groupId; }
    public Integer getQuestionNumber() { return questionNumber; }
    public void setQuestionNumber(Integer questionNumber) { this.questionNumber = questionNumber; }
    public Integer getPartNumber() { return partNumber; }
    public void setPartNumber(Integer partNumber) { this.partNumber = partNumber; }
    public String getQuestionText() { return questionText; }
    public void setQuestionText(String questionText) { this.questionText = questionText; }
    public String getQuestionTextVi() { return questionTextVi; }
    public void setQuestionTextVi(String questionTextVi) { this.questionTextVi = questionTextVi; }
    public String getTranscriptQuestionEn() { return transcriptQuestionEn; }
    public void setTranscriptQuestionEn(String transcriptQuestionEn) { this.transcriptQuestionEn = transcriptQuestionEn; }
    public Map<String, String> getOptions() { return options; }
    public void setOptions(Map<String, String> options) { this.options = options != null ? options : new HashMap<>(); }
    public Map<String, String> getTranscriptOptionsEn() { return transcriptOptionsEn; }
    public void setTranscriptOptionsEn(Map<String, String> transcriptOptionsEn) { this.transcriptOptionsEn = transcriptOptionsEn != null ? transcriptOptionsEn : new HashMap<>(); }
    public Map<String, String> getOptionsVi() { return optionsVi; }
    public void setOptionsVi(Map<String, String> optionsVi) { this.optionsVi = optionsVi != null ? optionsVi : new HashMap<>(); }
    public String getCorrectAnswer() { return correctAnswer; }
    public void setCorrectAnswer(String correctAnswer) { this.correctAnswer = correctAnswer; }
    public String getExplanationVi() { return explanationVi; }
    public void setExplanationVi(String explanationVi) { this.explanationVi = explanationVi; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getAudioUrl() { return audioUrl; }
    public void setAudioUrl(String audioUrl) { this.audioUrl = audioUrl; }
}
