package com.etstoeic.infrastructure.cache;

import com.etstoeic.common.AppException;
import com.etstoeic.config.CacheConfig;
import com.etstoeic.dto.ExamDtos.*;
import com.etstoeic.entity.*;
import com.etstoeic.repository.*;
import com.etstoeic.repository.GrammarLessonRepository.GrammarSummaryRow;
import com.etstoeic.repository.ToeicGrammarCheckpointRepository.RoadmapCheckpointSummaryRow;
import com.etstoeic.repository.ToeicGrammarLessonRepository.RoadmapLessonSummaryRow;
import com.etstoeic.infrastructure.storage.MediaStorageService;
import com.etstoeic.repository.TopicVocabRepository.TopicVocabMetaRow;
import com.etstoeic.service.DictationService;
import com.etstoeic.service.TestCatalogService;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Dedicated Spring bean holding @Cacheable methods for immutable/rarely-changing study catalogs.
 * Extracted into its own bean to guarantee Spring AOP proxy interception (no self-invocation bypass).
 */
@Service
@Transactional(readOnly = true)
public class StaticContentCacheService {

    public record CachedDictationSegment(
            Long id,
            Integer partNumber,
            Integer questionStart,
            Integer questionEnd,
            Integer segmentIndex,
            String label,
            String textEn,
            String textVi,
            List<Map<String, Object>> blanks,
            List<Map<String, String>> filteredVocab,
            String resolvedAudioUrl,
            String imageUrl
    ) {}

    private final TestCollectionRepository collectionRepository;
    private final ExamTestRepository testRepository;
    private final QuestionGroupRepository groupRepository;
    private final QuestionRepository questionRepository;
    private final GrammarLessonRepository grammarLessonRepository;
    private final ToeicGrammarLessonRepository roadmapLessonRepository;
    private final ToeicGrammarCheckpointRepository roadmapCheckpointRepository;
    private final TopicVocabRepository topicVocabRepository;
    private final CommonVocabRepository commonVocabRepository;
    private final VocabEntryRepository vocabEntryRepository;
    private final DictationSegmentRepository dictationSegmentRepository;
    private final MediaStorageService mediaStorageService;

    public StaticContentCacheService(
            TestCollectionRepository collectionRepository,
            ExamTestRepository testRepository,
            QuestionGroupRepository groupRepository,
            QuestionRepository questionRepository,
            GrammarLessonRepository grammarLessonRepository,
            ToeicGrammarLessonRepository roadmapLessonRepository,
            ToeicGrammarCheckpointRepository roadmapCheckpointRepository,
            TopicVocabRepository topicVocabRepository,
            CommonVocabRepository commonVocabRepository,
            VocabEntryRepository vocabEntryRepository,
            DictationSegmentRepository dictationSegmentRepository,
            MediaStorageService mediaStorageService
    ) {
        this.collectionRepository = collectionRepository;
        this.testRepository = testRepository;
        this.groupRepository = groupRepository;
        this.questionRepository = questionRepository;
        this.grammarLessonRepository = grammarLessonRepository;
        this.roadmapLessonRepository = roadmapLessonRepository;
        this.roadmapCheckpointRepository = roadmapCheckpointRepository;
        this.topicVocabRepository = topicVocabRepository;
        this.commonVocabRepository = commonVocabRepository;
        this.vocabEntryRepository = vocabEntryRepository;
        this.dictationSegmentRepository = dictationSegmentRepository;
        this.mediaStorageService = mediaStorageService;
    }

    @Cacheable(cacheNames = CacheConfig.COLLECTIONS, key = "'ALL'")
    public List<CollectionDto> getCollections() {
        List<TestCollection> collections = collectionRepository.findAllByOrderByYearDesc();
        List<ExamTest> tests = testRepository.findAllByPublishedTrueOrderByYearDescTestNumberAsc();
        Map<Integer, List<ExamTest>> byYear = tests.stream().collect(Collectors.groupingBy(ExamTest::getYear));

        return collections.stream().map(c -> {
            List<ExamTest> yt = byYear.getOrDefault(c.getYear(), List.of());
            long audioReady = yt.stream().filter(ExamTest::isHasAudio).count();
            return new CollectionDto(c.getId(), c.getYear(), c.getTitle(), c.getDescription(), yt.size(), audioReady);
        }).toList();
    }

    @Cacheable(cacheNames = CacheConfig.PUBLISHED_TESTS, key = "#year != null ? #year : 'ALL'")
    public List<ExamTest> getPublishedTests(Integer year) {
        List<ExamTest> list = (year != null)
                ? testRepository.findAllByYearAndPublishedTrueOrderByTestNumberAsc(year)
                : testRepository.findAllByPublishedTrueOrderByYearDescTestNumberAsc();
        return List.copyOf(list);
    }

    @Cacheable(cacheNames = CacheConfig.EXAM_PAPER, key = "#test.id + ':' + #normalizedParts.toString()")
    public TestPaperDto getExamPaper(ExamTest test, List<Integer> normalizedParts) {
        List<QuestionGroup> groups = groupRepository.findByTestIdAndPartNumberInOrderByQuestionStartAsc(test.getId(), normalizedParts);
        List<Question> questions = questionRepository.findByTestIdAndPartNumberInOrderByQuestionNumberAsc(test.getId(), normalizedParts);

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

        return new TestPaperDto(TestCatalogService.toSummary(test, null, 0L, mediaStorageService), groupDtos, qDtos);
    }

    @Cacheable(cacheNames = CacheConfig.QUESTION_NUMBER_MAP, key = "#testId")
    public Map<Integer, Long> getQuestionNumberToIdMap(Long testId) {
        List<Object[]> rows = questionRepository.findQuestionNumberAndIdByTestId(testId);
        Map<Integer, Long> map = new HashMap<>(Math.max(16, rows.size() * 2));
        for (Object[] row : rows) {
            map.put(((Number) row[0]).intValue(), ((Number) row[1]).longValue());
        }
        return Map.copyOf(map);
    }

    @Cacheable(cacheNames = CacheConfig.GRAMMAR_SUMMARIES, key = "'ALL'")
    public List<GrammarSummaryRow> getGrammarSummaries() {
        return List.copyOf(grammarLessonRepository.findAllSummariesOrderByGlobalOrderAsc());
    }

    @Cacheable(cacheNames = CacheConfig.GRAMMAR_LESSON, key = "#slug")
    public GrammarLesson getGrammarLessonBySlug(String slug) {
        return grammarLessonRepository.findBySlug(slug)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bài ngữ pháp: " + slug));
    }

    @Cacheable(cacheNames = CacheConfig.ROADMAP_LESSON_SUMMARIES, key = "'ALL'")
    public List<RoadmapLessonSummaryRow> getRoadmapLessonSummaries() {
        return List.copyOf(roadmapLessonRepository.findAllSummariesOrderByGlobalOrderAsc());
    }

    @Cacheable(cacheNames = CacheConfig.ROADMAP_CHECKPOINT_SUMMARIES, key = "'ALL'")
    public List<RoadmapCheckpointSummaryRow> getRoadmapCheckpointSummaries() {
        return List.copyOf(roadmapCheckpointRepository.findAllSummariesOrderByStageOrderAsc());
    }

    @Cacheable(cacheNames = CacheConfig.ROADMAP_LESSON, key = "#slug")
    public ToeicGrammarLesson getRoadmapLessonBySlug(String slug) {
        return roadmapLessonRepository.findBySlug(slug)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bài ngữ pháp TOEIC: " + slug));
    }

    @Cacheable(cacheNames = CacheConfig.ROADMAP_CHECKPOINT, key = "#stageKey")
    public ToeicGrammarCheckpoint getRoadmapCheckpointByStage(String stageKey) {
        return roadmapCheckpointRepository.findByStageKey(stageKey)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bài checkpoint: " + stageKey));
    }

    @Cacheable(cacheNames = CacheConfig.TOPIC_VOCAB_META, key = "'ALL'")
    public List<TopicVocabMetaRow> getTopicVocabMeta() {
        return List.copyOf(topicVocabRepository.findAllMetaOrderByTopicOrderAscSortOrderAsc());
    }

    @Cacheable(cacheNames = CacheConfig.TOPIC_VOCAB_BY_TOPIC, key = "#topicIdLower")
    public List<TopicVocab> getTopicVocabByTopic(String topicIdLower) {
        return List.copyOf(topicVocabRepository.findByTopicIdIgnoreCaseOrderBySortOrderAsc(topicIdLower));
    }

    @Cacheable(cacheNames = CacheConfig.TOPIC_VOCAB_ALL, key = "'ALL'")
    public List<TopicVocab> getAllTopicVocab() {
        return List.copyOf(topicVocabRepository.findAllByOrderByTopicOrderAscSortOrderAsc());
    }

    @Cacheable(cacheNames = CacheConfig.COMMON_VOCAB_1000, key = "'ALL'")
    public List<CommonVocab> getCommonVocab1000() {
        return List.copyOf(commonVocabRepository.findAllByOrderByRankOrderAsc());
    }

    @Cacheable(cacheNames = CacheConfig.VOCAB_ENTRY_TOTAL_COUNT, key = "'TOTAL'")
    public long getVocabEntryTotalCount() {
        return vocabEntryRepository.count();
    }

    @Cacheable(cacheNames = CacheConfig.DICTATION_PART_COUNTS, key = "#testId")
    public Map<Integer, Integer> getDictationPartCounts(Long testId) {
        Map<Integer, Integer> partCounts = new LinkedHashMap<>();
        for (int p = 1; p <= 4; p++) {
            partCounts.put(p, 0);
        }
        for (Object[] row : dictationSegmentRepository.countGroupedByPartForTest(testId)) {
            int p = ((Number) row[0]).intValue();
            int c = ((Number) row[1]).intValue();
            partCounts.put(p, c);
        }
        return Collections.unmodifiableMap(partCounts);
    }

    @Cacheable(cacheNames = CacheConfig.DICTATION_PART_SEGMENTS, key = "#testId + ':' + (#partNumber != null ? #partNumber : 0)")
    public List<CachedDictationSegment> getDictationSegments(Long testId, Integer partNumber) {
        List<DictationSegment> segments = (partNumber != null && partNumber >= 1 && partNumber <= 4)
                ? dictationSegmentRepository.findByTestIdAndPartNumberOrderByQuestionStartAscSegmentIndexAsc(testId, partNumber)
                : dictationSegmentRepository.findByTestIdOrderByPartNumberAscQuestionStartAscSegmentIndexAsc(testId);

        Map<Integer, String> qImageMap = Map.of();
        if (partNumber == null || partNumber == 1) {
            Map<Integer, String> m = new HashMap<>();
            for (Object[] row : questionRepository.findPart1ImageUrlsByTestId(testId)) {
                m.putIfAbsent(((Number) row[0]).intValue(), (String) row[1]);
            }
            qImageMap = m;
        }

        Map<Integer, String> gImageMap = Map.of();
        if (partNumber == null || partNumber >= 3) {
            Map<Integer, String> m = new HashMap<>();
            for (Object[] row : groupRepository.findPart34ImageUrlsByTestId(testId)) {
                m.putIfAbsent(((Number) row[0]).intValue(), (String) row[1]);
            }
            gImageMap = m;
        }

        final Map<Integer, String> p1Images = qImageMap;
        final Map<Integer, String> p34Images = gImageMap;

        return segments.stream().map(s -> {
            String img = s.getPartNumber() == 1
                    ? p1Images.get(s.getQuestionStart())
                    : (s.getPartNumber() >= 3 ? p34Images.get(s.getQuestionStart()) : null);
            return new CachedDictationSegment(
                    s.getId(),
                    s.getPartNumber(),
                    s.getQuestionStart(),
                    s.getQuestionEnd(),
                    s.getSegmentIndex(),
                    s.getLabel(),
                    s.getTextEn(),
                    s.getTextVi(),
                    s.getBlanks(),
                    DictationService.filterVocab(s.getTextEn(), s.getVocab()),
                    mediaStorageService.resolveAudioUrl(s.getAudioUrl()),
                    img
            );
        }).toList();
    }

    @Caching(evict = {
            @CacheEvict(cacheNames = CacheConfig.COLLECTIONS, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.PUBLISHED_TESTS, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.EXAM_PAPER, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.QUESTION_NUMBER_MAP, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.VOCAB_ENTRY_TOTAL_COUNT, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.DICTATION_PART_COUNTS, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.DICTATION_PART_SEGMENTS, allEntries = true)
    })
    public void evictTestCatalogCaches() {
        // Triggered on admin updates to tests/audio/questions
    }
}
