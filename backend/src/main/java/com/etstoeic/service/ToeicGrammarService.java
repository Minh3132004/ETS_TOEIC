package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.ToeicGrammarDtos.*;
import com.etstoeic.entity.ToeicGrammarCheckpoint;
import com.etstoeic.entity.ToeicGrammarLesson;
import com.etstoeic.entity.UserToeicGrammarProgress;
import com.etstoeic.repository.ToeicGrammarCheckpointRepository.RoadmapCheckpointSummaryRow;
import com.etstoeic.repository.ToeicGrammarLessonRepository.RoadmapLessonSummaryRow;
import com.etstoeic.repository.UserToeicGrammarProgressRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ToeicGrammarService {
    private final UserToeicGrammarProgressRepository progressRepository;
    private final ActivityService activityService;
    private final StaticContentCacheService cacheService;

    public ToeicGrammarService(
            UserToeicGrammarProgressRepository progressRepository,
            ActivityService activityService,
            StaticContentCacheService cacheService
    ) {
        this.progressRepository = progressRepository;
        this.activityService = activityService;
        this.cacheService = cacheService;
    }

    @Transactional(readOnly = true)
    public RoadmapOverviewDto getOverview(Long userId, String guestToken) {
        List<RoadmapLessonSummaryRow> lessons = cacheService.getRoadmapLessonSummaries();
        List<RoadmapCheckpointSummaryRow> checkpoints = cacheService.getRoadmapCheckpointSummaries();
        Map<String, UserToeicGrammarProgress> progMap = loadProgressMap(userId, guestToken);

        Map<String, RoadmapCheckpointSummaryRow> cpByStage = checkpoints.stream()
                .collect(Collectors.toMap(RoadmapCheckpointSummaryRow::stageKey, c -> c, (a, b) -> a));

        Map<String, List<RoadmapLessonSummaryRow>> byStage = new LinkedHashMap<>();
        for (RoadmapLessonSummaryRow l : lessons) {
            byStage.computeIfAbsent(l.stageKey(), k -> new ArrayList<>()).add(l);
        }

        int totalDone = 0;
        int passedCps = 0;
        List<RoadmapStageDto> stages = new ArrayList<>();

        for (Map.Entry<String, List<RoadmapLessonSummaryRow>> e : byStage.entrySet()) {
            String stageKey = e.getKey();
            List<RoadmapLessonSummaryRow> list = e.getValue();
            RoadmapLessonSummaryRow first = list.get(0);

            int stageDone = 0;
            List<RoadmapLessonSummaryDto> lDtos = new ArrayList<>();
            for (RoadmapLessonSummaryRow l : list) {
                UserToeicGrammarProgress p = progMap.get("LESSON:" + l.slug());
                boolean done = p != null && p.isCompleted();
                if (done) {
                    stageDone++;
                    totalDone++;
                }
                lDtos.add(new RoadmapLessonSummaryDto(
                        l.id(),
                        l.slug(),
                        l.stageKey(),
                        l.stageOrder(),
                        l.stageTitle(),
                        l.targetBand(),
                        l.lessonOrder(),
                        l.globalOrder(),
                        l.title(),
                        l.tagline(),
                        l.minutes(),
                        l.perTestP5(),
                        l.perTestP6(),
                        l.rulesCount(),
                        l.practiceCount(),
                        done,
                        p != null && p.getBestScore() != null ? p.getBestScore() : 0
                ));
            }

            RoadmapCheckpointSummaryDto cpDto = null;
            RoadmapCheckpointSummaryRow cp = cpByStage.get(stageKey);
            if (cp != null) {
                UserToeicGrammarProgress cpProg = progMap.get("CHECKPOINT:" + cp.stageKey());
                boolean passed = cpProg != null && cpProg.isCompleted();
                if (passed) passedCps++;
                cpDto = new RoadmapCheckpointSummaryDto(
                        cp.id(),
                        cp.stageKey(),
                        cp.stageOrder(),
                        cp.targetBand(),
                        cp.title(),
                        cp.passScore(),
                        cp.totalQuestions(),
                        passed,
                        cpProg != null && cpProg.getBestScore() != null ? cpProg.getBestScore() : 0
                );
            }

            stages.add(new RoadmapStageDto(
                    stageKey,
                    first.stageOrder(),
                    first.stageTitle(),
                    first.targetBand(),
                    stageDone,
                    list.size(),
                    lDtos,
                    cpDto
            ));
        }

        return new RoadmapOverviewDto(
                lessons.size(),
                totalDone,
                passedCps,
                checkpoints.size(),
                stages
        );
    }

    @Transactional(readOnly = true)
    public RoadmapLessonDetailDto getLesson(String slug, Long userId, String guestToken) {
        List<RoadmapLessonSummaryRow> all = cacheService.getRoadmapLessonSummaries();
        int idx = -1;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).slug().equals(slug)) {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            throw AppException.notFound("Không tìm thấy bài ngữ pháp TOEIC: " + slug);
        }
        ToeicGrammarLesson cur = cacheService.getRoadmapLessonBySlug(slug);
        RoadmapNavLinkDto prev = idx > 0
                ? new RoadmapNavLinkDto(all.get(idx - 1).slug(), all.get(idx - 1).title(), all.get(idx - 1).targetBand())
                : null;
        RoadmapNavLinkDto next = idx + 1 < all.size()
                ? new RoadmapNavLinkDto(all.get(idx + 1).slug(), all.get(idx + 1).title(), all.get(idx + 1).targetBand())
                : null;

        UserToeicGrammarProgress prog = loadSingleProgress("LESSON", cur.getSlug(), userId, guestToken);

        return new RoadmapLessonDetailDto(
                cur.getId(),
                cur.getSlug(),
                cur.getStageKey(),
                cur.getStageOrder(),
                cur.getStageTitle(),
                cur.getTargetBand(),
                cur.getLessonOrder(),
                cur.getGlobalOrder(),
                cur.getTitle(),
                cur.getTagline(),
                cur.getMinutes(),
                cur.getPerTestP5(),
                cur.getPerTestP6(),
                cur.getRuleFormula(),
                cur.getSheet(),
                cur.getPedagogy(),
                cur.getPractice(),
                cur.getTips(),
                prog != null && prog.isCompleted(),
                prog != null && prog.getBestScore() != null ? prog.getBestScore() : 0,
                prev,
                next
        );
    }

    @Transactional(readOnly = true)
    public RoadmapCheckpointDetailDto getCheckpoint(String stageKey, Long userId, String guestToken) {
        ToeicGrammarCheckpoint cp = cacheService.getRoadmapCheckpointByStage(stageKey);
        UserToeicGrammarProgress prog = loadSingleProgress("CHECKPOINT", cp.getStageKey(), userId, guestToken);
        return new RoadmapCheckpointDetailDto(
                cp.getId(),
                cp.getStageKey(),
                cp.getStageOrder(),
                cp.getTargetBand(),
                cp.getTitle(),
                cp.getPassScore(),
                cp.getTotalQuestions(),
                cp.getQuestions(),
                prog != null && prog.isCompleted(),
                prog != null && prog.getBestScore() != null ? prog.getBestScore() : 0
        );
    }

    @Transactional
    public RoadmapProgressResultDto saveProgress(SaveRoadmapProgressRequest req, Long userId, String guestToken) {
        if (userId == null && (guestToken == null || guestToken.isBlank())) {
            throw AppException.badRequest("Thiếu thông tin người dùng hoặc phiên khách");
        }
        String type;
        if ("CHECKPOINT".equalsIgnoreCase(req.itemType())) {
            type = "CHECKPOINT";
        } else if ("PART6".equalsIgnoreCase(req.itemType())) {
            type = "PART6";
        } else {
            type = "LESSON";
        }
        String key = req.itemKey().trim();

        Optional<UserToeicGrammarProgress> existing = userId != null
                ? progressRepository.findByUserIdAndItemTypeAndItemKey(userId, type, key)
                : progressRepository.findByGuestTokenAndUserIdIsNullAndItemTypeAndItemKey(guestToken.trim(), type, key);

        UserToeicGrammarProgress entity = existing.orElseGet(() -> {
            UserToeicGrammarProgress n = new UserToeicGrammarProgress();
            n.setUserId(userId);
            n.setGuestToken(userId == null ? guestToken.trim() : null);
            n.setItemType(type);
            n.setItemKey(key);
            n.setCompleted(false);
            n.setBestScore(0);
            n.setTotalQuestions(0);
            return n;
        });

        if (req.completed() != null) {
            if ("CHECKPOINT".equals(type) || "PART6".equals(type)) {
                entity.setCompleted(entity.isCompleted() || Boolean.TRUE.equals(req.completed()));
            } else {
                entity.setCompleted(req.completed());
            }
        }
        if (req.score() != null) {
            int total = req.totalQuestions() != null && req.totalQuestions() > 0 ? req.totalQuestions() : entity.getTotalQuestions();
            int clamped = Math.max(0, total > 0 ? Math.min(total, req.score()) : req.score());
            entity.setTotalQuestions(total);
            entity.setBestScore(Math.max(entity.getBestScore() != null ? entity.getBestScore() : 0, clamped));
        }
        entity.setUpdatedAt(Instant.now());
        entity = progressRepository.save(entity);
        if (userId != null) {
            activityService.recordStudyAction(userId, 1);
        }

        return new RoadmapProgressResultDto(
                entity.getItemType(),
                entity.getItemKey(),
                entity.isCompleted(),
                entity.getBestScore() != null ? entity.getBestScore() : 0,
                entity.getTotalQuestions() != null ? entity.getTotalQuestions() : 0
        );
    }

    private Map<String, UserToeicGrammarProgress> loadProgressMap(Long userId, String guestToken) {
        List<UserToeicGrammarProgress> list = List.of();
        if (userId != null) {
            list = progressRepository.findByUserId(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            list = progressRepository.findByGuestTokenAndUserIdIsNull(guestToken.trim());
        }
        return list.stream().collect(Collectors.toMap(
                p -> p.getItemType() + ":" + p.getItemKey(),
                p -> p,
                (a, b) -> a
        ));
    }

    private UserToeicGrammarProgress loadSingleProgress(String type, String key, Long userId, String guestToken) {
        if (userId != null) {
            return progressRepository.findByUserIdAndItemTypeAndItemKey(userId, type, key).orElse(null);
        } else if (guestToken != null && !guestToken.isBlank()) {
            return progressRepository.findByGuestTokenAndUserIdIsNullAndItemTypeAndItemKey(guestToken.trim(), type, key).orElse(null);
        }
        return null;
    }
}
