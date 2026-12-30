package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "toeic_grammar_checkpoints")
public class ToeicGrammarCheckpoint {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "stage_key", nullable = false, unique = true, length = 40)
    private String stageKey;

    @Column(name = "stage_order", nullable = false)
    private Integer stageOrder;

    @Column(name = "target_band", nullable = false, length = 20)
    private String targetBand;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "pass_score", nullable = false)
    private Integer passScore = 7;

    @Column(name = "total_questions", nullable = false)
    private Integer totalQuestions = 10;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "questions_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, Object>> questions = new ArrayList<>();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getStageKey() { return stageKey; }
    public void setStageKey(String stageKey) { this.stageKey = stageKey; }
    public Integer getStageOrder() { return stageOrder; }
    public void setStageOrder(Integer stageOrder) { this.stageOrder = stageOrder; }
    public String getTargetBand() { return targetBand; }
    public void setTargetBand(String targetBand) { this.targetBand = targetBand; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public Integer getPassScore() { return passScore; }
    public void setPassScore(Integer passScore) { this.passScore = passScore; }
    public Integer getTotalQuestions() { return totalQuestions; }
    public void setTotalQuestions(Integer totalQuestions) { this.totalQuestions = totalQuestions; }
    public List<Map<String, Object>> getQuestions() { return questions; }
    public void setQuestions(List<Map<String, Object>> questions) { this.questions = questions != null ? questions : new ArrayList<>(); }
}
