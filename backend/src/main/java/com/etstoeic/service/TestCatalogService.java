package com.etstoeic.service;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.ExamDtos.*;
import com.etstoeic.entity.ExamAttempt;
import com.etstoeic.entity.ExamTest;
import com.etstoeic.entity.Question;
import com.etstoeic.entity.QuestionGroup;
import com.etstoeic.entity.TestCollection;
import com.etstoeic.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class TestCatalogService {
    private final TestCollectionRepository collectionRepository;
    private final ExamTestRepository testRepository;
    private final QuestionGroupRepository groupRepository;
    private final QuestionRepository questionRepository;
    private final ExamAttemptRepository attemptRepository;
    private final MediaStorageService mediaStorageService;

    public TestCatalogService(
            TestCollectionRepository collectionRepository,
            ExamTestRepository testRepository,
            QuestionGroupRepository groupRepository,
            QuestionRepository questionRepository,
            ExamAttemptRepository attemptRepository,
            MediaStorageService mediaStorageService
    ) {
        this.collectionRepository = collectionRepository;
        this.testRepository = testRepository;
        this.groupRepository = groupRepository;
        this.questionRepository = questionRepository;
        this.attemptRepository = attemptRepository;
        this.mediaStorageService = mediaStorageService;
    }

    public List<CollectionDto> listCollections() {
        List<TestCollection> collections = collectionRepository.findAllByOrderByYearDesc();
        List<ExamTest> tests = testRepository.findAllByPublishedTrueOrderByYearDescTestNumberAsc();
        Map<Integer, List<ExamTest>> byYear = tests.stream().collect(Collectors.groupingBy(ExamTest::getYear));

        return collections.stream().map(c -> {
            List<ExamTest> yt = byYear.getOrDefault(c.getYear(), List.of());
            long audioReady = yt.stream().filter(ExamTest::isHasAudio).count();
            return new CollectionDto(c.getId(), c.getYear(), c.getTitle(), c.getDescription(), yt.size(), audioReady);
        }).toList();
    }

    public List<TestSummaryDto> listTests(Integer year, Boolean hasAudioOnly, String search, Long userId, String guestToken) {
        List<ExamTest> tests = (year != null)
                ? testRepository.findAllByYearAndPublishedTrueOrderByTestNumberAsc(year)
                : testRepository.findAllByPublishedTrueOrderByYearDescTestNumberAsc();

        Map<Long, List<ExamAttempt>> attemptsByTest = loadUserAttemptsByTest(userId, guestToken);

        return tests.stream()
                .filter(t -> hasAudioOnly == null || !hasAudioOnly || t.isHasAudio())
                .filter(t -> search == null || search.isBlank()
                        || t.getTitle().toLowerCase().contains(search.trim().toLowerCase())
                        || String.valueOf(t.getYear()).contains(search.trim()))
                .map(t -> toSummary(t, attemptsByTest.getOrDefault(t.getId(), List.of())))
                .toList();
    }

    public TestSummaryDto getTestSummary(String slugOrId, Long userId, String guestToken) {
        ExamTest test = resolveTest(slugOrId);
        Map<Long, List<ExamAttempt>> attemptsByTest = loadUserAttemptsByTest(userId, guestToken);
        return toSummary(test, attemptsByTest.getOrDefault(test.getId(), List.of()));
    }

    public TestPaperDto getExamPaper(ExamTest test, List<Integer> selectedParts) {
        List<Integer> parts = (selectedParts == null || selectedParts.isEmpty())
                ? List.of(1, 2, 3, 4, 5, 6, 7)
                : selectedParts;

        List<QuestionGroup> groups = groupRepository.findByTestIdAndPartNumberInOrderByQuestionStartAsc(test.getId(), parts);
        List<Question> questions = questionRepository.findByTestIdAndPartNumberInOrderByQuestionNumberAsc(test.getId(), parts);

        // During exam taking: hide Part 3/4 transcript (passageEn is only shown for Part 6/7 Reading!)
        List<GroupExamDto> groupDtos = groups.stream()
                .map(g -> new GroupExamDto(
                        g.getId(),
                        g.getPartNumber(),
                        g.getQuestionStart(),
                        g.getQuestionEnd(),
                        g.getInstruction(),
                        g.getPartNumber() >= 6 ? g.getPassageEn() : null,
                        g.getImageUrl(),
                        mediaStorageService.resolveAudioUrl(g.getAudioUrl())
                ))
                .toList();

        List<QuestionExamDto> qDtos = questions.stream()
                .map(q -> new QuestionExamDto(
                        q.getId(),
                        q.getGroupId(),
                        q.getQuestionNumber(),
                        q.getPartNumber(),
                        q.getPartNumber() <= 2 ? "" : q.getQuestionText(),
                        q.getPartNumber() <= 2 ? Map.of() : q.getOptions(),
                        q.getImageUrl(),
                        mediaStorageService.resolveAudioUrl(q.getAudioUrl())
                ))
                .toList();

        return new TestPaperDto(toSummary(test, List.of()), groupDtos, qDtos);
    }

    public ExamTest resolveTest(String slugOrId) {
        if (slugOrId.matches("\\d+")) {
            return testRepository.findById(Long.parseLong(slugOrId))
                    .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));
        }
        return testRepository.findBySlug(slugOrId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề: " + slugOrId));
    }

    private Map<Long, List<ExamAttempt>> loadUserAttemptsByTest(Long userId, String guestToken) {
        List<ExamAttempt> list = List.of();
        if (userId != null) {
            list = attemptRepository.findByUserIdOrderByStartedAtDesc(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            list = attemptRepository.findByGuestTokenOrderByStartedAtDesc(guestToken);
        }
        return list.stream().collect(Collectors.groupingBy(ExamAttempt::getTestId));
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

        String fullUrl = media != null ? media.resolveAudioUrl(t.getAudioFullUrl()) : t.getAudioFullUrl();
        Map<String, String> partUrls = media != null ? media.resolveAudioMap(t.getAudioPartUrls()) : t.getAudioPartUrls();

        return new TestSummaryDto(
                t.getId(), t.getYear(), t.getTestNumber(), t.getSlug(), t.getTitle(),
                fullUrl, partUrls, t.isHasAudio(),
                t.isHasQuestionAudio(), t.isHasDictation(),
                t.getDictationSegmentCount() != null ? t.getDictationSegmentCount() : 0,
                t.getTotalQuestions(), t.getDurationMinutes(), t.isPublished(),
                bestScore, count
        );
    }
}
