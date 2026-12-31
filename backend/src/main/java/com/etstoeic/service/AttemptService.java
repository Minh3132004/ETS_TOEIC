package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;
import com.etstoeic.infrastructure.storage.MediaStorageService;
import com.etstoeic.infrastructure.persistence.BulkPersistenceService;

import com.etstoeic.common.AppException;
import com.etstoeic.config.SharedConfigLoader;
import com.etstoeic.dto.ExamDtos.*;
import com.etstoeic.dto.VocabDtos.VocabEntryDto;
import com.etstoeic.entity.*;
import com.etstoeic.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AttemptService {
    private final ExamAttemptRepository attemptRepository;
    private final AttemptAnswerRepository answerRepository;
    private final ExamTestRepository testRepository;
    private final QuestionGroupRepository groupRepository;
    private final QuestionRepository questionRepository;
    private final VocabEntryRepository vocabRepository;
    private final UserVocabRepository userVocabRepository;
    private final TestCatalogService catalogService;
    private final SharedConfigLoader sharedConfig;
    private final MediaStorageService mediaStorageService;
    private final ActivityService activityService;
    private final StaticContentCacheService cacheService;
    private final BulkPersistenceService bulkPersistenceService;

    public AttemptService(
            ExamAttemptRepository attemptRepository,
            AttemptAnswerRepository answerRepository,
            ExamTestRepository testRepository,
            QuestionGroupRepository groupRepository,
            QuestionRepository questionRepository,
            VocabEntryRepository vocabRepository,
            UserVocabRepository userVocabRepository,
            TestCatalogService catalogService,
            SharedConfigLoader sharedConfig,
            MediaStorageService mediaStorageService,
            ActivityService activityService,
            StaticContentCacheService cacheService,
            BulkPersistenceService bulkPersistenceService
    ) {
        this.attemptRepository = attemptRepository;
        this.answerRepository = answerRepository;
        this.testRepository = testRepository;
        this.groupRepository = groupRepository;
        this.questionRepository = questionRepository;
        this.vocabRepository = vocabRepository;
        this.userVocabRepository = userVocabRepository;
        this.catalogService = catalogService;
        this.sharedConfig = sharedConfig;
        this.mediaStorageService = mediaStorageService;
        this.activityService = activityService;
        this.cacheService = cacheService;
        this.bulkPersistenceService = bulkPersistenceService;
    }

    @Transactional
    public AttemptSessionDto startAttempt(StartAttemptRequest req, Long userId) {
        ExamTest test = testRepository.findById(req.testId())
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));

        String mode = "PRACTICE".equalsIgnoreCase(req.mode()) ? "PRACTICE" : "FULL_TEST";
        List<Integer> parts = ("FULL_TEST".equals(mode) || req.selectedParts() == null || req.selectedParts().isEmpty())
                ? List.of(1, 2, 3, 4, 5, 6, 7)
                : req.selectedParts().stream().filter(p -> p >= 1 && p <= 7).distinct().sorted().toList();
        if (parts.isEmpty()) {
            throw AppException.badRequest("Vui lòng chọn ít nhất 1 Part để luyện tập");
        }

        int timeLimit = req.timeLimitSeconds() != null
                ? Math.max(0, req.timeLimitSeconds())
                : ("FULL_TEST".equals(mode) ? 7200 : 0);

        String guestToken = null;
        if (userId == null) {
            guestToken = (req.guestToken() != null && !req.guestToken().isBlank())
                    ? req.guestToken().trim()
                    : UUID.randomUUID().toString();
        }

        TestPaperDto paper = catalogService.getExamPaper(test, parts);

        ExamAttempt attempt = new ExamAttempt();
        attempt.setUserId(userId);
        attempt.setGuestToken(guestToken);
        attempt.setTestId(test.getId());
        attempt.setMode(mode);
        attempt.setSelectedParts(new ArrayList<>(parts));
        attempt.setTimeLimitSeconds(timeLimit);
        attempt.setTotalQuestions(paper.questions().size());
        attempt.setStatus("IN_PROGRESS");
        attempt = attemptRepository.save(attempt);

        return new AttemptSessionDto(
                attempt.getId(),
                guestToken,
                attempt.getMode(),
                attempt.getSelectedParts(),
                attempt.getTimeLimitSeconds(),
                attempt.getElapsedSeconds(),
                attempt.getStatus(),
                paper,
                Map.of(),
                List.of(),
                Map.of(),
                Map.of(),
                attempt.getStartedAt()
        );
    }

    @Transactional(readOnly = true)
    public AttemptSessionDto resumeAttempt(Long attemptId, Long userId, String guestToken) {
        ExamAttempt attempt = loadAuthorizedAttempt(attemptId, userId, guestToken);
        ExamTest test = testRepository.findById(attempt.getTestId())
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));
        TestPaperDto paper = catalogService.getExamPaper(test, attempt.getSelectedParts());

        List<AttemptAnswer> existing = answerRepository.findByAttemptIdOrderByQuestionNumberAsc(attempt.getId());
        Map<Integer, String> savedAnswers = new LinkedHashMap<>();
        List<Integer> flagged = new ArrayList<>();
        Map<Integer, String> notes = new LinkedHashMap<>();
        for (AttemptAnswer a : existing) {
            if (a.getSelectedAnswer() != null && !a.getSelectedAnswer().isBlank()) {
                savedAnswers.put(a.getQuestionNumber(), a.getSelectedAnswer());
            }
            if (a.isFlagged()) flagged.add(a.getQuestionNumber());
            if (a.getNote() != null && !a.getNote().isBlank()) notes.put(a.getQuestionNumber(), a.getNote());
        }

        return new AttemptSessionDto(
                attempt.getId(),
                attempt.getGuestToken(),
                attempt.getMode(),
                attempt.getSelectedParts(),
                attempt.getTimeLimitSeconds(),
                attempt.getElapsedSeconds(),
                attempt.getStatus(),
                paper,
                savedAnswers,
                flagged,
                notes,
                attempt.getHighlights(),
                attempt.getStartedAt()
        );
    }

    @Transactional
    public void saveDraft(Long attemptId, SaveDraftRequest req, Long userId) {
        ExamAttempt attempt = loadAuthorizedAttempt(attemptId, userId, req.guestToken());
        if (!"IN_PROGRESS".equals(attempt.getStatus())) {
            return;
        }
        if (req.elapsedSeconds() != null && req.elapsedSeconds() >= 0) {
            attempt.setElapsedSeconds(req.elapsedSeconds());
        }
        if (req.highlights() != null) {
            attempt.setHighlights(req.highlights());
        }
        upsertAnswers(attempt, req.answers());
        attemptRepository.save(attempt);
    }

    @Transactional
    public AttemptSummaryDto submitAttempt(Long attemptId, SubmitAttemptRequest req, Long userId) {
        ExamAttempt attempt = loadAuthorizedAttempt(attemptId, userId, req.guestToken());
        ExamTest test = testRepository.findById(attempt.getTestId())
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));

        if ("SUBMITTED".equals(attempt.getStatus())) {
            return toSummary(attempt, test);
        }

        if (req.elapsedSeconds() != null && req.elapsedSeconds() >= 0) {
            attempt.setElapsedSeconds(req.elapsedSeconds());
        }
        if (req.highlights() != null) {
            attempt.setHighlights(req.highlights());
        }
        upsertAnswers(attempt, req.answers());

        List<Question> questions = questionRepository.findByTestIdAndPartNumberInOrderByQuestionNumberAsc(
                test.getId(), attempt.getSelectedParts()
        );
        Map<Integer, AttemptAnswer> answerByQnum = answerRepository.findByAttemptIdOrderByQuestionNumberAsc(attempt.getId())
                .stream().collect(Collectors.toMap(AttemptAnswer::getQuestionNumber, Function.identity(), (a, b) -> b));

        int listeningCorrect = 0;
        int readingCorrect = 0;
        int totalAnswered = 0;
        Map<String, Map<String, Integer>> breakdown = new LinkedHashMap<>();

        List<AttemptAnswer> toUpdate = new ArrayList<>();
        for (Question q : questions) {
            String partKey = String.valueOf(q.getPartNumber());
            breakdown.computeIfAbsent(partKey, k -> {
                Map<String, Integer> m = new HashMap<>();
                m.put("correct", 0);
                m.put("total", 0);
                m.put("answered", 0);
                return m;
            });
            Map<String, Integer> stat = breakdown.get(partKey);
            stat.put("total", stat.get("total") + 1);

            AttemptAnswer ans = answerByQnum.get(q.getQuestionNumber());
            if (ans != null && ans.getSelectedAnswer() != null && !ans.getSelectedAnswer().isBlank()) {
                totalAnswered++;
                stat.put("answered", stat.get("answered") + 1);
                boolean correct = q.getCorrectAnswer().equalsIgnoreCase(ans.getSelectedAnswer().trim());
                ans.setIsCorrect(correct);
                toUpdate.add(ans);
                if (correct) {
                    stat.put("correct", stat.get("correct") + 1);
                    if (q.getPartNumber() <= 4) listeningCorrect++;
                    else readingCorrect++;
                }
            }
        }
        if (!toUpdate.isEmpty()) {
            answerRepository.saveAll(toUpdate);
        }

        Set<Integer> selectedPartSet = attempt.getSelectedParts() != null
                ? new HashSet<>(attempt.getSelectedParts())
                : Set.of();
        boolean hasFullListening = selectedPartSet.containsAll(List.of(1, 2, 3, 4));
        boolean hasFullReading = selectedPartSet.containsAll(List.of(5, 6, 7));
        boolean isFullTestScored = "FULL_TEST".equals(attempt.getMode()) && hasFullListening && hasFullReading;

        int listeningScore = hasFullListening ? sharedConfig.convertListeningScore(listeningCorrect) : 0;
        int readingScore = hasFullReading ? sharedConfig.convertReadingScore(readingCorrect) : 0;
        int totalScore = isFullTestScored ? (listeningScore + readingScore) : 0;

        attempt.setStatus("SUBMITTED");
        attempt.setSubmittedAt(Instant.now());
        attempt.setListeningCorrect(listeningCorrect);
        attempt.setReadingCorrect(readingCorrect);
        attempt.setTotalCorrect(listeningCorrect + readingCorrect);
        attempt.setTotalAnswered(totalAnswered);
        attempt.setTotalQuestions(questions.size());
        attempt.setListeningScore(listeningScore);
        attempt.setReadingScore(readingScore);
        attempt.setTotalScore(totalScore);
        attempt.setPartBreakdown(breakdown);
        attempt = attemptRepository.save(attempt);
        if (attempt.getUserId() != null) {
            activityService.recordStudyAction(attempt.getUserId(), 1);
        }

        return toSummary(attempt, test);
    }

    @Transactional(readOnly = true)
    public AttemptReviewDto getAttemptReview(Long attemptId, Long userId, String guestToken) {
        ExamAttempt attempt = loadAuthorizedAttempt(attemptId, userId, guestToken);
        if (!"SUBMITTED".equals(attempt.getStatus())) {
            throw AppException.badRequest("Bài làm chưa được nộp nên chưa thể xem đáp án chi tiết");
        }
        ExamTest test = testRepository.findById(attempt.getTestId())
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));

        List<QuestionGroup> groups = groupRepository.findByTestIdAndPartNumberInOrderByQuestionStartAsc(
                test.getId(), attempt.getSelectedParts()
        );
        List<Question> questions = questionRepository.findByTestIdAndPartNumberInOrderByQuestionNumberAsc(
                test.getId(), attempt.getSelectedParts()
        );
        Map<Integer, AttemptAnswer> answerMap = answerRepository.findByAttemptIdOrderByQuestionNumberAsc(attempt.getId())
                .stream().collect(Collectors.toMap(AttemptAnswer::getQuestionNumber, Function.identity(), (a, b) -> b));

        // Load vocab linked to this test and group by questionNumber (query saved status only for words in this test)
        List<VocabEntry> allVocab = vocabRepository.findByTestIdOrderByQuestionNumberAscIdAsc(test.getId());
        Set<String> savedWords = Set.of();
        if (userId != null && !allVocab.isEmpty()) {
            List<String> testWords = allVocab.stream()
                    .map(v -> v.getWord().toLowerCase())
                    .distinct()
                    .toList();
            savedWords = userVocabRepository.findLowerWordsByUserIdAndWordIn(userId, testWords);
        }

        Map<Integer, List<VocabEntryDto>> vocabByQ = new HashMap<>();
        for (VocabEntry v : allVocab) {
            if (v.getQuestionNumber() != null) {
                vocabByQ.computeIfAbsent(v.getQuestionNumber(), k -> new ArrayList<>())
                        .add(VocabService.toEntryDto(v, savedWords.contains(v.getWord().toLowerCase())));
            }
        }

        List<GroupReviewDto> groupDtos = groups.stream().map(g -> new GroupReviewDto(
                g.getId(), g.getPartNumber(), g.getQuestionStart(), g.getQuestionEnd(),
                g.getInstruction(), g.getPassageEn(), g.getPassageVi(), g.getImageUrl(),
                mediaStorageService.resolveAudioUrl(g.getAudioUrl())
        )).toList();

        List<QuestionReviewDto> qDtos = questions.stream().map(q -> {
            AttemptAnswer ans = answerMap.get(q.getQuestionNumber());
            return new QuestionReviewDto(
                    q.getId(), q.getGroupId(), q.getQuestionNumber(), q.getPartNumber(),
                    q.getQuestionText(), q.getQuestionTextVi(), q.getTranscriptQuestionEn(),
                    q.getOptions(), q.getTranscriptOptionsEn(), q.getOptionsVi(),
                    q.getCorrectAnswer(),
                    ans != null ? ans.getSelectedAnswer() : null,
                    ans != null ? ans.getIsCorrect() : Boolean.FALSE,
                    ans != null && ans.isFlagged(),
                    ans != null ? ans.getNote() : null,
                    q.getExplanationVi(),
                    q.getImageUrl(),
                    mediaStorageService.resolveAudioUrl(q.getAudioUrl()),
                    vocabByQ.getOrDefault(q.getQuestionNumber(), List.of())
            );
        }).toList();

        return new AttemptReviewDto(
                toSummary(attempt, test),
                catalogService.toSummary(test, List.of()),
                groupDtos,
                qDtos
        );
    }

    @Transactional(readOnly = true)
    public List<AttemptSummaryDto> listHistory(Long userId, String guestToken) {
        List<ExamAttempt> attempts;
        if (userId != null) {
            attempts = attemptRepository.findByUserIdOrderByStartedAtDesc(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            attempts = attemptRepository.findByGuestTokenAndUserIdIsNullOrderByStartedAtDesc(guestToken.trim());
        } else {
            return List.of();
        }
        Map<Long, ExamTest> testMap = testRepository.findAllById(
                attempts.stream().map(ExamAttempt::getTestId).collect(Collectors.toSet())
        ).stream().collect(Collectors.toMap(ExamTest::getId, Function.identity()));

        return attempts.stream()
                .filter(a -> "SUBMITTED".equals(a.getStatus()) && testMap.containsKey(a.getTestId()))
                .map(a -> toSummary(a, testMap.get(a.getTestId())))
                .toList();
    }

    private void upsertAnswers(ExamAttempt attempt, List<AnswerDraftItem> items) {
        if (items == null || items.isEmpty()) return;
        Map<Integer, Long> qIdByNum = cacheService.getQuestionNumberToIdMap(attempt.getTestId());
        List<BulkPersistenceService.AnswerUpsertRow> rows = new ArrayList<>(items.size());

        for (AnswerDraftItem item : items) {
            if (item.questionNumber() == null) continue;
            Long questionId = qIdByNum.get(item.questionNumber());
            if (questionId == null) continue;

            boolean updateSelected = item.selectedAnswer() != null;
            String normalizedSelected = null;
            if (updateSelected) {
                String clean = item.selectedAnswer().trim().toUpperCase();
                normalizedSelected = clean.isEmpty() ? null : clean.substring(0, 1);
            }
            boolean updateFlagged = item.flagged() != null;
            boolean updateNote = item.note() != null;
            if (!updateSelected && !updateFlagged && !updateNote) {
                continue;
            }
            rows.add(new BulkPersistenceService.AnswerUpsertRow(
                    questionId,
                    item.questionNumber(),
                    updateSelected,
                    normalizedSelected,
                    updateFlagged,
                    item.flagged(),
                    updateNote,
                    item.note()
            ));
        }

        if (!rows.isEmpty()) {
            bulkPersistenceService.batchUpsertAttemptAnswers(attempt.getId(), rows);
        }
    }

    private ExamAttempt loadAuthorizedAttempt(Long attemptId, Long userId, String guestToken) {
        ExamAttempt attempt = attemptRepository.findById(attemptId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy phiên làm bài"));
        if (attempt.getUserId() != null) {
            if (!Objects.equals(attempt.getUserId(), userId)) {
                throw AppException.forbidden("Bạn không có quyền truy cập bài làm này");
            }
        } else {
            String normalizedGuest = guestToken != null ? guestToken.trim() : null;
            if (attempt.getGuestToken() == null || !Objects.equals(attempt.getGuestToken(), normalizedGuest)) {
                throw AppException.forbidden("Phiên làm bài khách không khớp");
            }
        }
        return attempt;
    }

    public static AttemptSummaryDto toSummary(ExamAttempt a, ExamTest t) {
        return new AttemptSummaryDto(
                a.getId(), a.getTestId(), t.getSlug(), t.getTitle(), t.getYear(),
                a.getMode(), a.getSelectedParts(), a.getStatus(), a.getElapsedSeconds(),
                a.getListeningCorrect(), a.getReadingCorrect(), a.getTotalCorrect(),
                a.getTotalAnswered(), a.getTotalQuestions(),
                a.getListeningScore(), a.getReadingScore(), a.getTotalScore(),
                a.getPartBreakdown(), a.getStartedAt(), a.getSubmittedAt()
        );
    }
}
