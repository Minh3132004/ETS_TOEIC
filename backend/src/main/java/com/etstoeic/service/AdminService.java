package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;
import com.etstoeic.infrastructure.storage.MediaStorageService;
import com.etstoeic.infrastructure.persistence.BulkPersistenceService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.AdminDtos.*;
import com.etstoeic.dto.AuthDtos.UserDto;
import com.etstoeic.dto.ExamDtos.TestSummaryDto;
import com.etstoeic.entity.ExamTest;
import com.etstoeic.entity.Question;
import com.etstoeic.entity.User;
import com.etstoeic.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AdminService {
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final ExamTestRepository testRepository;
    private final QuestionRepository questionRepository;
    private final VocabEntryRepository vocabRepository;
    private final ExamAttemptRepository attemptRepository;
    private final DictationSegmentRepository dictationSegmentRepository;
    private final MediaStorageService mediaStorageService;
    private final StaticContentCacheService cacheService;
    private final BulkPersistenceService bulkPersistenceService;

    public AdminService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            ExamTestRepository testRepository,
            QuestionRepository questionRepository,
            VocabEntryRepository vocabRepository,
            ExamAttemptRepository attemptRepository,
            DictationSegmentRepository dictationSegmentRepository,
            MediaStorageService mediaStorageService,
            StaticContentCacheService cacheService,
            BulkPersistenceService bulkPersistenceService
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.testRepository = testRepository;
        this.questionRepository = questionRepository;
        this.vocabRepository = vocabRepository;
        this.attemptRepository = attemptRepository;
        this.dictationSegmentRepository = dictationSegmentRepository;
        this.mediaStorageService = mediaStorageService;
        this.cacheService = cacheService;
        this.bulkPersistenceService = bulkPersistenceService;
    }

    @Transactional(readOnly = true)
    public AdminOverviewDto getOverview() {
        List<ExamTest> tests = testRepository.findAllByOrderByYearDescTestNumberAsc();
        Map<Integer, List<ExamTest>> byYear = tests.stream().collect(Collectors.groupingBy(ExamTest::getYear));

        List<YearCoverageDto> coverage = byYear.entrySet().stream()
                .sorted(Map.Entry.<Integer, List<ExamTest>>comparingByKey().reversed())
                .map(e -> new YearCoverageDto(
                        e.getKey(),
                        e.getValue().size(),
                        e.getValue().stream().filter(ExamTest::isHasAudio).count()
                ))
                .toList();

        long withQuestionAudio = tests.stream().filter(ExamTest::isHasQuestionAudio).count();
        long withDictation = tests.stream().filter(ExamTest::isHasDictation).count();

        return new AdminOverviewDto(
                userRepository.count(),
                tests.size(),
                testRepository.countByHasAudioTrue(),
                withQuestionAudio,
                withDictation,
                dictationSegmentRepository.count(),
                mediaStorageService.isR2PublicEnabled(),
                mediaStorageService.getR2PublicUrl(),
                questionRepository.count(),
                vocabRepository.count(),
                attemptRepository.countByStatus("SUBMITTED"),
                coverage
        );
    }

    @Transactional(readOnly = true)
    public List<TestSummaryDto> listAllTests() {
        return testRepository.findAllByOrderByYearDescTestNumberAsc().stream()
                .map(t -> TestCatalogService.toSummary(t, List.of(), mediaStorageService))
                .toList();
    }

    @Transactional
    public TestSummaryDto updateTest(Long testId, UpdateTestRequest req) {
        ExamTest test = testRepository.findById(testId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));
        boolean publishedChanged = req.published() != null && req.published() != test.isPublished();
        if (req.title() != null && !req.title().isBlank()) test.setTitle(req.title().trim());
        if (req.durationMinutes() != null && req.durationMinutes() > 0) test.setDurationMinutes(req.durationMinutes());
        if (req.published() != null) test.setPublished(req.published());
        ExamTest saved = testRepository.save(test);
        cacheService.evictTestCatalogCaches();
        if (publishedChanged && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    bulkPersistenceService.refreshVocabMaterializedViews();
                }
            });
        }
        return TestCatalogService.toSummary(saved, List.of(), mediaStorageService);
    }

    @Transactional
    public TestSummaryDto uploadTestAudio(Long testId, Integer partNumber, MultipartFile file) {
        ExamTest test = testRepository.findById(testId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));
        String publicUrl = mediaStorageService.storeAudio(test.getYear(), test.getTestNumber(), partNumber, file);
        if (partNumber != null && partNumber >= 1 && partNumber <= 4) {
            Map<String, String> map = new HashMap<>(test.getAudioPartUrls());
            map.put(String.valueOf(partNumber), publicUrl);
            test.setAudioPartUrls(map);
        } else {
            test.setAudioFullUrl(publicUrl);
        }
        test.setHasAudio(true);
        ExamTest saved = testRepository.save(test);
        cacheService.evictTestCatalogCaches();
        return TestCatalogService.toSummary(saved, List.of(), mediaStorageService);
    }

    @Transactional
    public AdminQuestionDto updateQuestion(Long questionId, UpdateQuestionRequest req) {
        Question q = questionRepository.findById(questionId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy câu hỏi"));
        if (req.questionText() != null) q.setQuestionText(req.questionText());
        if (req.questionTextVi() != null) q.setQuestionTextVi(req.questionTextVi());
        if (req.options() != null) q.setOptions(req.options());
        if (req.optionsVi() != null) q.setOptionsVi(req.optionsVi());
        if (req.correctAnswer() != null && req.correctAnswer().matches("[ABCDabcd]")) {
            q.setCorrectAnswer(req.correctAnswer().toUpperCase());
        }
        if (req.explanationVi() != null) q.setExplanationVi(req.explanationVi());
        Question saved = questionRepository.save(q);
        cacheService.evictTestCatalogCaches();
        return new AdminQuestionDto(
                saved.getId(),
                saved.getTestId(),
                saved.getQuestionNumber(),
                saved.getPartNumber(),
                saved.getQuestionText(),
                saved.getQuestionTextVi(),
                saved.getOptions(),
                saved.getOptionsVi(),
                saved.getCorrectAnswer(),
                saved.getExplanationVi()
        );
    }

    @Transactional(readOnly = true)
    public List<UserDto> listUsers() {
        return userRepository.findAll().stream()
                .sorted(Comparator.comparing(User::getCreatedAt).reversed())
                .map(AuthService::toDto)
                .toList();
    }

    @Transactional
    public UserDto updateUser(Long targetUserId, UpdateUserRequest req, Long currentAdminId) {
        User u = userRepository.findById(targetUserId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy người dùng"));
        if (targetUserId.equals(currentAdminId) && (!req.enabled() || !"ADMIN".equalsIgnoreCase(req.role()))) {
            throw AppException.badRequest("Không thể tự hạ quyền hoặc tự khóa tài khoản Admin đang dùng");
        }
        String role = "ADMIN".equalsIgnoreCase(req.role()) ? "ADMIN" : "USER";
        boolean shouldRevokeSessions = !req.enabled() || !role.equalsIgnoreCase(u.getRole());
        u.setRole(role);
        u.setEnabled(req.enabled());
        User saved = userRepository.save(u);
        if (shouldRevokeSessions) {
            refreshTokenRepository.revokeAllForUser(targetUserId, Instant.now());
        }
        return AuthService.toDto(saved);
    }
}
