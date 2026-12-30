package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "toeic_grammar_lessons")
public class ToeicGrammarLesson {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 120)
    private String slug;

    @Column(name = "stage_key", nullable = false, length = 40)
    private String stageKey;

    @Column(name = "stage_order", nullable = false)
    private Integer stageOrder;

    @Column(name = "stage_title", nullable = false, length = 160)
    private String stageTitle;

    @Column(name = "target_band", nullable = false, length = 20)
    private String targetBand;

    @Column(name = "lesson_order", nullable = false)
    private Integer lessonOrder;

    @Column(name = "global_order", nullable = false)
    private Integer globalOrder;

    @Column(nullable = false, length = 300)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String tagline;

    @Column(nullable = false)
    private Integer minutes = 10;

    @Column(name = "per_test_p5", nullable = false)
    private Double perTestP5 = 0.0;

    @Column(name = "per_test_p6", nullable = false)
    private Double perTestP6 = 0.0;

    @Column(name = "rule_formula", columnDefinition = "TEXT")
    private String ruleFormula;

    @Column(name = "rules_count", nullable = false)
    private Integer rulesCount = 0;

    @Column(name = "practice_count", nullable = false)
    private Integer practiceCount = 0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "sheet_json", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> sheet = new LinkedHashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "pedagogy_json", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> pedagogy = new LinkedHashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "practice_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, Object>> practice = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "tips_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, Object>> tips = new ArrayList<>();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public String getStageKey() { return stageKey; }
    public void setStageKey(String stageKey) { this.stageKey = stageKey; }
    public Integer getStageOrder() { return stageOrder; }
    public void setStageOrder(Integer stageOrder) { this.stageOrder = stageOrder; }
    public String getStageTitle() { return stageTitle; }
    public void setStageTitle(String stageTitle) { this.stageTitle = stageTitle; }
    public String getTargetBand() { return targetBand; }
    public void setTargetBand(String targetBand) { this.targetBand = targetBand; }
    public Integer getLessonOrder() { return lessonOrder; }
    public void setLessonOrder(Integer lessonOrder) { this.lessonOrder = lessonOrder; }
    public Integer getGlobalOrder() { return globalOrder; }
    public void setGlobalOrder(Integer globalOrder) { this.globalOrder = globalOrder; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }
    public Integer getMinutes() { return minutes; }
    public void setMinutes(Integer minutes) { this.minutes = minutes; }
    public Double getPerTestP5() { return perTestP5; }
    public void setPerTestP5(Double perTestP5) { this.perTestP5 = perTestP5; }
    public Double getPerTestP6() { return perTestP6; }
    public void setPerTestP6(Double perTestP6) { this.perTestP6 = perTestP6; }
    public String getRuleFormula() { return ruleFormula; }
    public void setRuleFormula(String ruleFormula) { this.ruleFormula = ruleFormula; }
    public Integer getRulesCount() { return rulesCount; }
    public void setRulesCount(Integer rulesCount) { this.rulesCount = rulesCount; }
    public Integer getPracticeCount() { return practiceCount; }
    public void setPracticeCount(Integer practiceCount) { this.practiceCount = practiceCount; }
    public Map<String, Object> getSheet() { return sheet; }
    public void setSheet(Map<String, Object> sheet) { this.sheet = sheet != null ? sheet : new LinkedHashMap<>(); }
    public Map<String, Object> getPedagogy() { return pedagogy; }
    public void setPedagogy(Map<String, Object> pedagogy) { this.pedagogy = pedagogy != null ? pedagogy : new LinkedHashMap<>(); }
    public List<Map<String, Object>> getPractice() { return practice; }
    public void setPractice(List<Map<String, Object>> practice) { this.practice = practice != null ? practice : new ArrayList<>(); }
    public List<Map<String, Object>> getTips() { return tips; }
    public void setTips(List<Map<String, Object>> tips) { this.tips = tips != null ? tips : new ArrayList<>(); }
}
