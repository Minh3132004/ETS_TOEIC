package com.etstoeic.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "vocab_entries")
public class VocabEntry {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "test_id", nullable = false)
    private Long testId;

    @Column(name = "part_number", nullable = false)
    private Integer partNumber;

    @Column(name = "question_number")
    private Integer questionNumber;

    @Column(nullable = false, length = 200)
    private String word;

    @Column(name = "part_of_speech", length = 80)
    private String partOfSpeech;

    @Column(name = "cefr_level", length = 12)
    private String cefrLevel;

    @Column(name = "ipa_us", length = 150)
    private String ipaUs;

    @Column(name = "ipa_uk", length = 150)
    private String ipaUk;

    @Column(name = "meaning_vi", columnDefinition = "TEXT")
    private String meaningVi;

    @Column(name = "example_en", columnDefinition = "TEXT")
    private String exampleEn;

    @Column(name = "example_vi", columnDefinition = "TEXT")
    private String exampleVi;

    @Column(columnDefinition = "TEXT")
    private String collocations;

    @Column(columnDefinition = "TEXT")
    private String synonyms;

    @Column(columnDefinition = "TEXT")
    private String antonyms;

    @Column(name = "word_family", columnDefinition = "TEXT")
    private String wordFamily;

    @Column(name = "toeic_tip", columnDefinition = "TEXT")
    private String toeicTip;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getTestId() { return testId; }
    public void setTestId(Long testId) { this.testId = testId; }
    public Integer getPartNumber() { return partNumber; }
    public void setPartNumber(Integer partNumber) { this.partNumber = partNumber; }
    public Integer getQuestionNumber() { return questionNumber; }
    public void setQuestionNumber(Integer questionNumber) { this.questionNumber = questionNumber; }
    public String getWord() { return word; }
    public void setWord(String word) { this.word = word; }
    public String getPartOfSpeech() { return partOfSpeech; }
    public void setPartOfSpeech(String partOfSpeech) { this.partOfSpeech = partOfSpeech; }
    public String getCefrLevel() { return cefrLevel; }
    public void setCefrLevel(String cefrLevel) { this.cefrLevel = cefrLevel; }
    public String getIpaUs() { return ipaUs; }
    public void setIpaUs(String ipaUs) { this.ipaUs = ipaUs; }
    public String getIpaUk() { return ipaUk; }
    public void setIpaUk(String ipaUk) { this.ipaUk = ipaUk; }
    public String getMeaningVi() { return meaningVi; }
    public void setMeaningVi(String meaningVi) { this.meaningVi = meaningVi; }
    public String getExampleEn() { return exampleEn; }
    public void setExampleEn(String exampleEn) { this.exampleEn = exampleEn; }
    public String getExampleVi() { return exampleVi; }
    public void setExampleVi(String exampleVi) { this.exampleVi = exampleVi; }
    public String getCollocations() { return collocations; }
    public void setCollocations(String collocations) { this.collocations = collocations; }
    public String getSynonyms() { return synonyms; }
    public void setSynonyms(String synonyms) { this.synonyms = synonyms; }
    public String getAntonyms() { return antonyms; }
    public void setAntonyms(String antonyms) { this.antonyms = antonyms; }
    public String getWordFamily() { return wordFamily; }
    public void setWordFamily(String wordFamily) { this.wordFamily = wordFamily; }
    public String getToeicTip() { return toeicTip; }
    public void setToeicTip(String toeicTip) { this.toeicTip = toeicTip; }
}
