package com.etstoeic.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "common_vocab")
public class CommonVocab {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "rank_order", nullable = false, unique = true)
    private Integer rankOrder;

    @Column(name = "unit_number", nullable = false)
    private Integer unitNumber;

    @Column(nullable = false, length = 200)
    private String word;

    @Column(name = "part_of_speech", length = 60)
    private String partOfSpeech;

    @Column(length = 180)
    private String ipa;

    @Column(name = "meaning_vi", columnDefinition = "TEXT", nullable = false)
    private String meaningVi;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Integer getRankOrder() { return rankOrder; }
    public void setRankOrder(Integer rankOrder) { this.rankOrder = rankOrder; }
    public Integer getUnitNumber() { return unitNumber; }
    public void setUnitNumber(Integer unitNumber) { this.unitNumber = unitNumber; }
    public String getWord() { return word; }
    public void setWord(String word) { this.word = word; }
    public String getPartOfSpeech() { return partOfSpeech; }
    public void setPartOfSpeech(String partOfSpeech) { this.partOfSpeech = partOfSpeech; }
    public String getIpa() { return ipa; }
    public void setIpa(String ipa) { this.ipa = ipa; }
    public String getMeaningVi() { return meaningVi; }
    public void setMeaningVi(String meaningVi) { this.meaningVi = meaningVi; }
}
