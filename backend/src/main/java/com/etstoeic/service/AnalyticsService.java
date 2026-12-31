package com.etstoeic.service;

import com.etstoeic.dto.AnalyticsDtos.*;
import com.etstoeic.dto.ExamDtos.AttemptSummaryDto;
import com.etstoeic.entity.ExamAttempt;
import com.etstoeic.entity.ExamTest;
import com.etstoeic.entity.User;
import com.etstoeic.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class AnalyticsService {
    private static final Map<Integer, String> PART_TITLES = Map.of(
            1, "Part 1 · Photographs",
            2, "Part 2 · Question-Response",
            3, "Part 3 · Conversations",
            4, "Part 4 · Talks",
            5, "Part 5 · Incomplete Sentences",
            6, "Part 6 · Text Completion",
            7, "Part 7 · Reading Comprehension"
    );

    private final ExamAttemptRepository attemptRepository;
    private final ExamTestRepository testRepository;
    private final UserRepository userRepository;
    private final UserVocabRepository userVocabRepository;

    public AnalyticsService(
            ExamAttemptRepository attemptRepository,
            ExamTestRepository testRepository,
            UserRepository userRepository,
            UserVocabRepository userVocabRepository
    ) {
        this.attemptRepository = attemptRepository;
        this.testRepository = testRepository;
        this.userRepository = userRepository;
        this.userVocabRepository = userVocabRepository;
    }

    public AnalyticsOverviewDto getOverview(Long userId, String guestToken) {
        List<ExamAttempt> submitted;
        List<ExamAttempt> all;
        int targetScore = 750;
        long savedVocab = 0;
        long dueVocab = 0;

        if (userId != null) {
            submitted = attemptRepository.findByUserIdAndStatusOrderBySubmittedAtAsc(userId, "SUBMITTED");
            targetScore = userRepository.findById(userId).map(User::getTargetScore).orElse(750);
            savedVocab = userVocabRepository.countByUserId(userId);
            dueVocab = userVocabRepository.countByUserIdAndNextReviewAtLessThanEqual(userId, Instant.now());
        } else if (guestToken != null && !guestToken.isBlank()) {
            submitted = attemptRepository.findByGuestTokenAndUserIdIsNullAndStatusOrderBySubmittedAtAsc(guestToken.trim(), "SUBMITTED");
        } else {
            submitted = List.of();
        }
        all = submitted;

        Map<Long, ExamTest> testMap = testRepository.findAllById(
                all.stream().map(ExamAttempt::getTestId).collect(Collectors.toSet())
        ).stream().collect(Collectors.toMap(ExamTest::getId, Function.identity()));

        List<ExamAttempt> fullTests = submitted.stream().filter(a -> "FULL_TEST".equals(a.getMode())).toList();
        Integer highestScore = fullTests.stream().map(ExamAttempt::getTotalScore).max(Integer::compareTo).orElse(null);
        Integer avgScore = fullTests.isEmpty() ? null : (int) Math.round(
                fullTests.stream().mapToInt(ExamAttempt::getTotalScore).average().orElse(0)
        );

        long totalQ = submitted.stream().mapToLong(ExamAttempt::getTotalQuestions).sum();
        long totalC = submitted.stream().mapToLong(ExamAttempt::getTotalCorrect).sum();
        double overallAcc = totalQ > 0 ? Math.round((totalC * 1000.0) / totalQ) / 10.0 : 0.0;

        // Aggregate accuracy across Parts 1-7
        long[] partCorrect = new long[8];
        long[] partTotal = new long[8];
        for (ExamAttempt a : submitted) {
            if (a.getPartBreakdown() == null) continue;
            a.getPartBreakdown().forEach((k, v) -> {
                try {
                    int p = Integer.parseInt(k);
                    if (p >= 1 && p <= 7) {
                        partCorrect[p] += v.getOrDefault("correct", 0);
                        partTotal[p] += v.getOrDefault("total", 0);
                    }
                } catch (NumberFormatException ignored) {}
            });
        }

        List<PartStatDto> partStats = new ArrayList<>();
        for (int p = 1; p <= 7; p++) {
            double acc = partTotal[p] > 0 ? Math.round((partCorrect[p] * 1000.0) / partTotal[p]) / 10.0 : 0.0;
            partStats.add(new PartStatDto(p, PART_TITLES.get(p), partCorrect[p], partTotal[p], acc));
        }

        List<Integer> weakest = partStats.stream()
                .filter(ps -> ps.totalQuestions() > 0)
                .sorted(Comparator.comparingDouble(PartStatDto::accuracyPercent))
                .limit(2)
                .map(PartStatDto::partNumber)
                .toList();

        List<ScoreTrendPointDto> trend = fullTests.stream().map(a -> {
            ExamTest t = testMap.get(a.getTestId());
            double acc = a.getTotalQuestions() > 0
                    ? Math.round((a.getTotalCorrect() * 1000.0) / a.getTotalQuestions()) / 10.0
                    : 0.0;
            return new ScoreTrendPointDto(
                    a.getId(),
                    t != null ? t.getTitle() : ("Test #" + a.getTestId()),
                    a.getMode(),
                    a.getListeningScore(),
                    a.getReadingScore(),
                    a.getTotalScore(),
                    acc,
                    a.getSubmittedAt()
            );
        }).toList();

        List<AttemptSummaryDto> recent = submitted.stream()
                .filter(a -> testMap.containsKey(a.getTestId()))
                .sorted(Comparator.comparing(
                        (ExamAttempt a) -> a.getSubmittedAt() != null ? a.getSubmittedAt() : a.getStartedAt(),
                        Comparator.nullsLast(Comparator.reverseOrder())
                ))
                .limit(50)
                .map(a -> AttemptService.toSummary(a, testMap.get(a.getTestId())))
                .toList();

        return new AnalyticsOverviewDto(
                submitted.size(),
                fullTests.size(),
                highestScore,
                avgScore,
                targetScore,
                totalQ,
                overallAcc,
                savedVocab,
                dueVocab,
                partStats,
                weakest,
                trend,
                recent
        );
    }
}
