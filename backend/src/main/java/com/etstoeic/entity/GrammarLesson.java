package com.etstoeic.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "grammar_lessons")
public class GrammarLesson {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 200)
    private String slug;

    @Column(name = "category_slug", nullable = false, length = 60)
    private String categorySlug;

    @Column(name = "category_title", nullable = false, length = 160)
    private String categoryTitle;

    @Column(name = "category_order", nullable = false)
    private Integer categoryOrder;

    @Column(name = "lesson_order", nullable = false)
    private Integer lessonOrder;

    @Column(name = "global_order", nullable = false)
    private Integer globalOrder;

    @Column(name = "title_vi", nullable = false, length = 300)
    private String titleVi;

    @Column(name = "title_en", length = 300)
    private String titleEn;

    @Column(name = "cefr_level", nullable = false, length = 10)
    private String cefrLevel;

    @Column(columnDefinition = "TEXT")
    private String summary;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "sections_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, String>> sections = new ArrayList<>();

    @Column(name = "content_html", columnDefinition = "TEXT", nullable = false)
    private String contentHtml;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "quizzes_json", columnDefinition = "jsonb", nullable = false)
    private List<Map<String, Object>> quizzes = new ArrayList<>();

    @Column(name = "quiz_count", nullable = false)
    private Integer quizCount = 0;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public String getCategorySlug() { return categorySlug; }
    public void setCategorySlug(String categorySlug) { this.categorySlug = categorySlug; }
    public String getCategoryTitle() { return categoryTitle; }
    public void setCategoryTitle(String categoryTitle) { this.categoryTitle = categoryTitle; }
    public Integer getCategoryOrder() { return categoryOrder; }
    public void setCategoryOrder(Integer categoryOrder) { this.categoryOrder = categoryOrder; }
    public Integer getLessonOrder() { return lessonOrder; }
    public void setLessonOrder(Integer lessonOrder) { this.lessonOrder = lessonOrder; }
    public Integer getGlobalOrder() { return globalOrder; }
    public void setGlobalOrder(Integer globalOrder) { this.globalOrder = globalOrder; }
    public String getTitleVi() { return titleVi; }
    public void setTitleVi(String titleVi) { this.titleVi = titleVi; }
    public String getTitleEn() { return titleEn; }
    public void setTitleEn(String titleEn) { this.titleEn = titleEn; }
    public String getCefrLevel() { return cefrLevel; }
    public void setCefrLevel(String cefrLevel) { this.cefrLevel = cefrLevel; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public List<Map<String, String>> getSections() { return sections; }
    public void setSections(List<Map<String, String>> sections) { this.sections = sections != null ? sections : new ArrayList<>(); }
    public String getContentHtml() { return contentHtml; }
    public void setContentHtml(String contentHtml) { this.contentHtml = contentHtml; }
    public List<Map<String, Object>> getQuizzes() { return quizzes; }
    public void setQuizzes(List<Map<String, Object>> quizzes) { this.quizzes = quizzes != null ? quizzes : new ArrayList<>(); }
    public Integer getQuizCount() { return quizCount; }
    public void setQuizCount(Integer quizCount) { this.quizCount = quizCount != null ? quizCount : 0; }
}
