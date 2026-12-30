package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "topic_vocab")
public class TopicVocab {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_id", nullable = false, unique = true, length = 60)
    private String sourceId;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(nullable = false, length = 220)
    private String word;

    @Column(length = 200)
    private String ipa;

    @Column(name = "part_of_speech", length = 80)
    private String partOfSpeech;

    @Column(name = "meaning_vi", columnDefinition = "TEXT", nullable = false)
    private String meaningVi;

    @Column(name = "topic_id", nullable = false, length = 60)
    private String topicId;

    @Column(name = "topic_order", nullable = false)
    private Integer topicOrder;

    @Column(name = "topic_title_vi", nullable = false, length = 160)
    private String topicTitleVi;

    @Column(name = "topic_title_en", nullable = false, length = 160)
    private String topicTitleEn;

    @Column(name = "target_band", nullable = false, length = 20)
    private String targetBand;

    @Column(name = "cefr_level", length = 10)
    private String cefrLevel;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "examples_json", columnDefinition = "jsonb", nullable = false)
    private List<String> examples = new ArrayList<>();

    @Column(name = "mnemonic_tip", columnDefinition = "TEXT")
    private String mnemonicTip;

    @Column(name = "paraphrase_pair", length = 260)
    private String paraphrasePair;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getSourceId() { return sourceId; }
    public void setSourceId(String sourceId) { this.sourceId = sourceId; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
    public String getWord() { return word; }
    public void setWord(String word) { this.word = word; }
    public String getIpa() { return ipa; }
    public void setIpa(String ipa) { this.ipa = ipa; }
    public String getPartOfSpeech() { return partOfSpeech; }
    public void setPartOfSpeech(String partOfSpeech) { this.partOfSpeech = partOfSpeech; }
    public String getMeaningVi() { return meaningVi; }
    public void setMeaningVi(String meaningVi) { this.meaningVi = meaningVi; }
    public String getTopicId() { return topicId; }
    public void setTopicId(String topicId) { this.topicId = topicId; }
    public Integer getTopicOrder() { return topicOrder; }
    public void setTopicOrder(Integer topicOrder) { this.topicOrder = topicOrder; }
    public String getTopicTitleVi() { return topicTitleVi; }
    public void setTopicTitleVi(String topicTitleVi) { this.topicTitleVi = topicTitleVi; }
    public String getTopicTitleEn() { return topicTitleEn; }
    public void setTopicTitleEn(String topicTitleEn) { this.topicTitleEn = topicTitleEn; }
    public String getTargetBand() { return targetBand; }
    public void setTargetBand(String targetBand) { this.targetBand = targetBand; }
    public String getCefrLevel() { return cefrLevel; }
    public void setCefrLevel(String cefrLevel) { this.cefrLevel = cefrLevel; }
    public List<String> getExamples() { return examples; }
    public void setExamples(List<String> examples) { this.examples = examples != null ? examples : new ArrayList<>(); }
    public String getMnemonicTip() { return mnemonicTip; }
    public void setMnemonicTip(String mnemonicTip) { this.mnemonicTip = mnemonicTip; }
    public String getParaphrasePair() { return paraphrasePair; }
    public void setParaphrasePair(String paraphrasePair) { this.paraphrasePair = paraphrasePair; }
}
