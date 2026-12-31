package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.GrammarDtos.*;
import com.etstoeic.entity.GrammarLesson;
import com.etstoeic.entity.UserGrammarProgress;
import com.etstoeic.repository.GrammarLessonRepository;
import com.etstoeic.repository.GrammarLessonRepository.GrammarSummaryRow;
import com.etstoeic.repository.UserGrammarProgressRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class GrammarService {
    private final GrammarLessonRepository lessonRepository;
    private final UserGrammarProgressRepository progressRepository;
    private final ActivityService activityService;
    private final StaticContentCacheService cacheService;

    public GrammarService(
            GrammarLessonRepository lessonRepository,
            UserGrammarProgressRepository progressRepository,
            ActivityService activityService,
            StaticContentCacheService cacheService
    ) {
        this.lessonRepository = lessonRepository;
        this.progressRepository = progressRepository;
        this.activityService = activityService;
        this.cacheService = cacheService;
    }

    @Transactional(readOnly = true)
    public GrammarOverviewDto getOverview(
            String category,
            String cefr,
            String q,
            Boolean uncompletedOnly,
            Long userId,
            String guestToken
    ) {
        List<GrammarSummaryRow> all = cacheService.getGrammarSummaries();
        Map<Long, UserGrammarProgress> progMap = loadProgressMap(userId, guestToken);

        // Build category summaries & CEFR counts across full catalog (without loading 2.26MB HTML/JSONB)
        Map<String, List<GrammarSummaryRow>> byCat = new LinkedHashMap<>();
        Map<String, Integer> cefrCounts = new LinkedHashMap<>();
        for (String lvl : List.of("A1", "A2", "B1", "B2", "C1")) {
            cefrCounts.put(lvl, 0);
        }
        int totalCompleted = 0;

        for (GrammarSummaryRow l : all) {
            byCat.computeIfAbsent(l.categorySlug(), k -> new ArrayList<>()).add(l);
            cefrCounts.merge(l.cefrLevel().toUpperCase(), 1, Integer::sum);
            UserGrammarProgress p = progMap.get(l.id());
            if (p != null && p.isCompleted()) {
                totalCompleted++;
            }
        }

        List<GrammarCategoryDto> categories = new ArrayList<>();
        for (List<GrammarSummaryRow> list : byCat.values()) {
            GrammarSummaryRow first = list.get(0);
            int catDone = (int) list.stream()
                    .filter(l -> {
                        UserGrammarProgress p = progMap.get(l.id());
                        return p != null && p.isCompleted();
                    })
                    .count();
            categories.add(new GrammarCategoryDto(
                    first.categorySlug(),
                    first.categoryTitle(),
                    first.categoryOrder(),
                    list.size(),
                    catDone
            ));
        }

        String catNorm = category != null ? category.trim().toLowerCase() : "";
        String cefrNorm = cefr != null ? cefr.trim().toUpperCase() : "";
        String qNorm = q != null ? q.trim().toLowerCase() : "";

        List<GrammarLessonSummaryDto> filtered = all.stream()
                .filter(l -> catNorm.isEmpty() || l.categorySlug().equalsIgnoreCase(catNorm))
                .filter(l -> cefrNorm.isEmpty() || l.cefrLevel().equalsIgnoreCase(cefrNorm))
                .filter(l -> {
                    if (qNorm.isEmpty()) return true;
                    return (l.titleVi() != null && l.titleVi().toLowerCase().contains(qNorm))
                            || (l.titleEn() != null && l.titleEn().toLowerCase().contains(qNorm))
                            || (l.summary() != null && l.summary().toLowerCase().contains(qNorm));
                })
                .filter(l -> {
                    if (uncompletedOnly == null || !uncompletedOnly) return true;
                    UserGrammarProgress p = progMap.get(l.id());
                    return p == null || !p.isCompleted();
                })
                .map(l -> {
                    UserGrammarProgress p = progMap.get(l.id());
                    return new GrammarLessonSummaryDto(
                            l.id(),
                            l.slug(),
                            l.categorySlug(),
                            l.categoryTitle(),
                            l.categoryOrder(),
                            l.lessonOrder(),
                            l.globalOrder(),
                            l.titleVi(),
                            l.titleEn(),
                            l.cefrLevel(),
                            l.summary(),
                            l.quizCount(),
                            p != null && p.isCompleted(),
                            p != null && p.getQuizScore() != null ? p.getQuizScore() : 0
                    );
                })
                .toList();

        return new GrammarOverviewDto(all.size(), totalCompleted, categories, cefrCounts, filtered);
    }

    @Transactional(readOnly = true)
    public GrammarLessonDetailDto getLesson(String slug, Long userId, String guestToken) {
        List<GrammarSummaryRow> all = cacheService.getGrammarSummaries();
        int idx = -1;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).slug().equals(slug)) {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            throw AppException.notFound("Không tìm thấy bài ngữ pháp: " + slug);
        }

        GrammarSummaryRow summary = all.get(idx);
        GrammarLesson cur = cacheService.getGrammarLessonBySlug(slug);
        int catTotal = (int) all.stream()
                .filter(l -> l.categorySlug().equals(summary.categorySlug()))
                .count();

        GrammarNavLinkDto prev = idx > 0 ? toNav(all.get(idx - 1)) : null;
        GrammarNavLinkDto next = idx + 1 < all.size() ? toNav(all.get(idx + 1)) : null;

        UserGrammarProgress prog = loadSingleProgress(cur.getId(), userId, guestToken);

        return new GrammarLessonDetailDto(
                cur.getId(),
                cur.getSlug(),
                cur.getCategorySlug(),
                cur.getCategoryTitle(),
                cur.getLessonOrder(),
                catTotal,
                cur.getGlobalOrder(),
                cur.getTitleVi(),
                cur.getTitleEn(),
                cur.getCefrLevel(),
                cur.getSummary(),
                cur.getSections(),
                cur.getContentHtml(),
                cur.getQuizzes(),
                prog != null && prog.isCompleted(),
                prog != null && prog.getQuizScore() != null ? prog.getQuizScore() : 0,
                prog != null && prog.getQuizTotal() != null && prog.getQuizTotal() > 0 ? prog.getQuizTotal() : cur.getQuizCount(),
                prev,
                next
        );
    }

    @Transactional
    public GrammarProgressResultDto saveProgress(SaveGrammarProgressRequest req, Long userId, String guestToken) {
        if (userId == null && (guestToken == null || guestToken.isBlank())) {
            throw AppException.badRequest("Thiếu thông tin người dùng hoặc phiên khách");
        }
        GrammarLesson lesson = lessonRepository.findById(req.lessonId())
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bài ngữ pháp"));

        Optional<UserGrammarProgress> existing = userId != null
                ? progressRepository.findByUserIdAndLessonId(userId, lesson.getId())
                : progressRepository.findByGuestTokenAndUserIdIsNullAndLessonId(guestToken.trim(), lesson.getId());

        UserGrammarProgress entity = existing.orElseGet(() -> {
            UserGrammarProgress n = new UserGrammarProgress();
            n.setUserId(userId);
            n.setGuestToken(userId == null ? guestToken.trim() : null);
            n.setLessonId(lesson.getId());
            n.setCompleted(false);
            n.setQuizScore(0);
            n.setQuizTotal(lesson.getQuizCount());
            return n;
        });

        if (req.completed() != null) {
            entity.setCompleted(req.completed());
        }
        if (req.quizScore() != null) {
            int maxTotal = req.quizTotal() != null && req.quizTotal() > 0 ? req.quizTotal() : lesson.getQuizCount();
            int clampedScore = Math.max(0, Math.min(maxTotal, req.quizScore()));
            entity.setQuizTotal(maxTotal);
            entity.setQuizScore(Math.max(entity.getQuizScore() != null ? entity.getQuizScore() : 0, clampedScore));
            if (req.completed() == null && maxTotal > 0 && clampedScore * 100 / maxTotal >= 60) {
                entity.setCompleted(true);
            }
        }
        entity.setUpdatedAt(Instant.now());
        entity = progressRepository.save(entity);
        if (userId != null) {
            activityService.recordStudyAction(userId, 1);
        }

        return new GrammarProgressResultDto(
                entity.getLessonId(),
                entity.isCompleted(),
                entity.getQuizScore() != null ? entity.getQuizScore() : 0,
                entity.getQuizTotal() != null ? entity.getQuizTotal() : lesson.getQuizCount()
        );
    }

    private GrammarNavLinkDto toNav(GrammarSummaryRow l) {
        return new GrammarNavLinkDto(l.slug(), l.titleVi(), l.cefrLevel(), l.lessonOrder());
    }

    private Map<Long, UserGrammarProgress> loadProgressMap(Long userId, String guestToken) {
        List<UserGrammarProgress> list = List.of();
        if (userId != null) {
            list = progressRepository.findByUserId(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            list = progressRepository.findByGuestTokenAndUserIdIsNull(guestToken.trim());
        }
        return list.stream().collect(Collectors.toMap(UserGrammarProgress::getLessonId, p -> p, (a, b) -> a));
    }

    private UserGrammarProgress loadSingleProgress(Long lessonId, Long userId, String guestToken) {
        if (userId != null) {
            return progressRepository.findByUserIdAndLessonId(userId, lessonId).orElse(null);
        } else if (guestToken != null && !guestToken.isBlank()) {
            return progressRepository.findByGuestTokenAndUserIdIsNullAndLessonId(guestToken.trim(), lessonId).orElse(null);
        }
        return null;
    }
}
