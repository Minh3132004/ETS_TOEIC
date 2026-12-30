package com.etstoeic.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "user_vocab")
public class UserVocab {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "vocab_entry_id")
    private Long vocabEntryId;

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

    @Column(name = "meaning_vi", columnDefinition = "TEXT", nullable = false)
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

    @Column(name = "personal_note", columnDefinition = "TEXT")
    private String personalNote;

    @Column(nullable = false)
    private Integer repetitions = 0;

    @Column(name = "interval_days", nullable = false)
    private Integer intervalDays = 0;

    @Column(name = "ease_factor", nullable = false)
    private Double easeFactor = 2.5;

    @Column(name = "next_review_at", nullable = false)
    private Instant nextReviewAt = Instant.now();

    @Column(name = "last_reviewed_at")
    private Instant lastReviewedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getVocabEntryId() { return vocabEntryId; }
    public void setVocabEntryId(Long vocabEntryId) { this.vocabEntryId = vocabEntryId; }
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
    public String getPersonalNote() { return personalNote; }
    public void setPersonalNote(String personalNote) { this.personalNote = personalNote; }
    public Integer getRepetitions() { return repetitions; }
    public void setRepetitions(Integer repetitions) { this.repetitions = repetitions; }
    public Integer getIntervalDays() { return intervalDays; }
    public void setIntervalDays(Integer intervalDays) { this.intervalDays = intervalDays; }
    public Double getEaseFactor() { return easeFactor; }
    public void setEaseFactor(Double easeFactor) { this.easeFactor = easeFactor; }
    public Instant getNextReviewAt() { return nextReviewAt; }
    public void setNextReviewAt(Instant nextReviewAt) { this.nextReviewAt = nextReviewAt; }
    public Instant getLastReviewedAt() { return lastReviewedAt; }
    public void setLastReviewedAt(Instant lastReviewedAt) { this.lastReviewedAt = lastReviewedAt; }
    public Instant getCreatedAt() { return createdAt; }
}
