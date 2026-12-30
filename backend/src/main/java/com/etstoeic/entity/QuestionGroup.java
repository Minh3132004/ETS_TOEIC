package com.etstoeic.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "question_groups")
public class QuestionGroup {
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

    @Column(columnDefinition = "TEXT")
    private String instruction;

    @Column(name = "passage_en", columnDefinition = "TEXT")
    private String passageEn;

    @Column(name = "passage_vi", columnDefinition = "TEXT")
    private String passageVi;

    @Column(name = "image_url", length = 500)
    private String imageUrl;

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
    public String getInstruction() { return instruction; }
    public void setInstruction(String instruction) { this.instruction = instruction; }
    public String getPassageEn() { return passageEn; }
    public void setPassageEn(String passageEn) { this.passageEn = passageEn; }
    public String getPassageVi() { return passageVi; }
    public void setPassageVi(String passageVi) { this.passageVi = passageVi; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getAudioUrl() { return audioUrl; }
    public void setAudioUrl(String audioUrl) { this.audioUrl = audioUrl; }
}
