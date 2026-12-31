package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;
import com.etstoeic.infrastructure.storage.MediaStorageService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.ExamDtos.*;
import com.etstoeic.entity.ExamAttempt;
import com.etstoeic.entity.ExamTest;
import com.etstoeic.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@Transactional(readOnly = true)
public class TestCatalogService {
    private record AttemptTestStat(Integer bestScore, long count) {}

    private final ExamTestRepository testRepository;
    private final ExamAttemptRepository attemptRepository;
    private final MediaStorageService mediaStorageService;
    private final StaticContentCacheService cacheService;

    public TestCatalogService(
            ExamTestRepository testRepository,
            ExamAttemptRepository attemptRepository,
            MediaStorageService mediaStorageService,
            StaticContentCacheService cacheService
    ) {
        this.testRepository = testRepository;
        this.attemptRepository = attemptRepository;
        this.mediaStorageService = mediaStorageService;
        this.cacheService = cacheService;
    }

    public List<CollectionDto> listCollections() {
        return cacheService.getCollections();
    }

    public List<TestSummaryDto> listTests(Integer year, Boolean hasAudioOnly, String search, Long userId, String guestToken) {
        List<ExamTest> tests = cacheService.getPublishedTests(year);
        Map<Long, AttemptTestStat> statsByTest = loadUserAttemptStatsByTest(userId, guestToken);

        return tests.stream()
                .filter(t -> hasAudioOnly == null || !hasAudioOnly || t.isHasAudio())
                .filter(t -> search == null || search.isBlank()
                        || t.getTitle().toLowerCase().contains(search.trim().toLowerCase())
                        || String.valueOf(t.getYear()).contains(search.trim()))
                .map(t -> {
                    AttemptTestStat st = statsByTest.get(t.getId());
                    return toSummary(t, st != null ? st.bestScore() : null, st != null ? st.count() : 0L, mediaStorageService);
                })
                .toList();
    }

    public TestSummaryDto getTestSummary(String slugOrId, Long userId, String guestToken) {
        ExamTest test = resolveTest(slugOrId);
        Map<Long, AttemptTestStat> statsByTest = loadUserAttemptStatsByTest(userId, guestToken);
        AttemptTestStat st = statsByTest.get(test.getId());
        return toSummary(test, st != null ? st.bestScore() : null, st != null ? st.count() : 0L, mediaStorageService);
    }

    public TestPaperDto getExamPaper(ExamTest test, List<Integer> selectedParts) {
        List<Integer> parts = (selectedParts == null || selectedParts.isEmpty())
                ? List.of(1, 2, 3, 4, 5, 6, 7)
                : selectedParts.stream().distinct().sorted().toList();
        return cacheService.getExamPaper(test, parts);
    }

    public ExamTest resolveTest(String slugOrId) {
        if (slugOrId.matches("\\d+")) {
            return testRepository.findById(Long.parseLong(slugOrId))
                    .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));
        }
        return testRepository.findBySlug(slugOrId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề: " + slugOrId));
    }

    private Map<Long, AttemptTestStat> loadUserAttemptStatsByTest(Long userId, String guestToken) {
        List<Object[]> rows = List.of();
        if (userId != null) {
            rows = attemptRepository.findSubmittedStatsByUserId(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            rows = attemptRepository.findSubmittedStatsByGuestToken(guestToken.trim());
        }
        if (rows.isEmpty()) {
            return Map.of();
        }
        Map<Long, AttemptTestStat> map = new HashMap<>(rows.size() * 2);
        for (Object[] row : rows) {
            Long testId = ((Number) row[0]).longValue();
            Integer bestScore = row[1] != null ? ((Number) row[1]).intValue() : null;
            long count = ((Number) row[2]).longValue();
            map.put(testId, new AttemptTestStat(bestScore, count));
        }
        return map;
    }

    public TestSummaryDto toSummary(ExamTest t, List<ExamAttempt> attempts) {
        return toSummary(t, attempts, mediaStorageService);
    }

    public static TestSummaryDto toSummary(ExamTest t, List<ExamAttempt> attempts, MediaStorageService media) {
        Integer bestScore = attempts.stream()
                .filter(a -> "SUBMITTED".equals(a.getStatus()) && "FULL_TEST".equals(a.getMode()))
                .map(ExamAttempt::getTotalScore)
                .filter(s -> s != null && s > 0)
                .max(Integer::compareTo)
                .orElse(null);
        long count = attempts.stream().filter(a -> "SUBMITTED".equals(a.getStatus())).count();
        return toSummary(t, bestScore, count, media);
    }

    public static TestSummaryDto toSummary(ExamTest t, Integer bestScore, long attemptCount, MediaStorageService media) {
        String fullUrl = media != null ? media.resolveAudioUrl(t.getAudioFullUrl()) : t.getAudioFullUrl();
        Map<String, String> partUrls = media != null ? media.resolveAudioMap(t.getAudioPartUrls()) : t.getAudioPartUrls();

        return new TestSummaryDto(
                t.getId(), t.getYear(), t.getTestNumber(), t.getSlug(), t.getTitle(),
                fullUrl, partUrls, t.isHasAudio(),
                t.isHasQuestionAudio(), t.isHasDictation(),
                t.getDictationSegmentCount() != null ? t.getDictationSegmentCount() : 0,
                t.getTotalQuestions(), t.getDurationMinutes(), t.isPublished(),
                bestScore, attemptCount
        );
    }
}
