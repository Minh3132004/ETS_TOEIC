package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;
import com.etstoeic.infrastructure.persistence.BulkPersistenceService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.VocabDtos.*;
import com.etstoeic.entity.CommonVocab;
import com.etstoeic.entity.UserCommonVocabProgress;
import com.etstoeic.entity.UserVocab;
import com.etstoeic.entity.VocabEntry;
import com.etstoeic.repository.CommonVocabRepository;
import com.etstoeic.repository.UserCommonVocabProgressRepository;
import com.etstoeic.repository.UserVocabRepository;
import com.etstoeic.repository.VocabEntryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class VocabService {
    private final VocabEntryRepository vocabEntryRepository;
    private final UserVocabRepository userVocabRepository;
    private final CommonVocabRepository commonVocabRepository;
    private final UserCommonVocabProgressRepository commonProgressRepository;
    private final ActivityService activityService;
    private final StaticContentCacheService cacheService;
    private final BulkPersistenceService bulkPersistenceService;

    public VocabService(
            VocabEntryRepository vocabEntryRepository,
            UserVocabRepository userVocabRepository,
            CommonVocabRepository commonVocabRepository,
            UserCommonVocabProgressRepository commonProgressRepository,
            ActivityService activityService,
            StaticContentCacheService cacheService,
            BulkPersistenceService bulkPersistenceService
    ) {
        this.vocabEntryRepository = vocabEntryRepository;
        this.userVocabRepository = userVocabRepository;
        this.commonVocabRepository = commonVocabRepository;
        this.commonProgressRepository = commonProgressRepository;
        this.activityService = activityService;
        this.cacheService = cacheService;
        this.bulkPersistenceService = bulkPersistenceService;
    }

    @Transactional(readOnly = true)
    public Page<VocabEntryDto> searchDictionary(
            String q,
            String cefr,
            Integer part,
            Integer year,
            Long testId,
            int page,
            int size,
            Long userId
    ) {
        String safeQ = q != null ? q.trim() : "";
        String safeCefr = cefr != null ? cefr.trim() : "";
        int safePart = part != null && part > 0 ? part : 0;
        int safeYear = year != null && year > 0 ? year : 0;
        long safeTestId = testId != null && testId > 0 ? testId : 0L;
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)));

        Page<VocabEntry> res;
        if (safeTestId == 0 && safePart == 0 && safeYear > 0) {
            res = vocabEntryRepository.searchDictionaryByYear(safeYear, safeQ, safeCefr, pageable);
        } else if (safeTestId == 0 && safePart == 0) {
            res = vocabEntryRepository.searchDictionaryCanonical(safeQ, safeCefr, pageable);
        } else {
            res = vocabEntryRepository.searchDictionary(safeQ, safeCefr, safePart, safeYear, safeTestId, pageable);
        }

        Set<String> saved;
        if (userId != null && !res.isEmpty()) {
            List<String> pageWords = res.getContent().stream()
                    .map(v -> v.getWord().toLowerCase())
                    .distinct()
                    .toList();
            saved = userVocabRepository.findLowerWordsByUserIdAndWordIn(userId, pageWords);
        } else {
            saved = Set.of();
        }
        return res.map(v -> toEntryDto(v, saved.contains(v.getWord().toLowerCase())));
    }

    @Transactional
    public int addDictionaryYearToFlashcards(Long userId, int year) {
        List<VocabEntry> words = vocabEntryRepository.findDistinctByYear(year);
        if (words.isEmpty()) {
            throw AppException.notFound("Không tìm thấy từ vựng cho bộ đề năm " + year);
        }
        Set<String> existing = new HashSet<>(userVocabRepository.findLowerWordsByUserId(userId));

        List<UserVocab> toSave = new ArrayList<>();
        for (VocabEntry v : words) {
            String key = v.getWord() != null ? v.getWord().trim().toLowerCase() : "";
            if (key.isEmpty() || existing.contains(key)) continue;
            UserVocab uv = new UserVocab();
            uv.setUserId(userId);
            uv.setVocabEntryId(v.getId());
            uv.setWord(v.getWord().trim());
            uv.setPartOfSpeech(v.getPartOfSpeech());
            uv.setCefrLevel(v.getCefrLevel());
            uv.setIpaUs(v.getIpaUs());
            uv.setIpaUk(v.getIpaUk());
            uv.setMeaningVi(v.getMeaningVi() != null && !v.getMeaningVi().isBlank() ? v.getMeaningVi().trim() : v.getWord().trim());
            uv.setExampleEn(v.getExampleEn());
            uv.setExampleVi(v.getExampleVi());
            uv.setCollocations(v.getCollocations());
            uv.setSynonyms(v.getSynonyms());
            uv.setAntonyms(v.getAntonyms());
            uv.setWordFamily(v.getWordFamily());
            uv.setToeicTip(v.getToeicTip());
            toSave.add(uv);
            existing.add(key);
        }
        return bulkPersistenceService.batchInsertUserVocab(toSave);
    }

    @Transactional(readOnly = true)
    public CommonVocabOverviewDto getCommon1000(Integer unit, String q, String pos, String letter, Boolean unlearnedOnly, Long userId) {
        List<CommonVocab> all = cacheService.getCommonVocab1000();

        Set<Long> masteredIds = userId != null
                ? commonProgressRepository.findByUserIdAndMasteredTrue(userId).stream()
                        .map(UserCommonVocabProgress::getCommonVocabId).collect(Collectors.toSet())
                : Set.of();

        // Build 20 unit summaries
        Map<Integer, List<CommonVocab>> byUnit = all.stream()
                .collect(Collectors.groupingBy(CommonVocab::getUnitNumber, TreeMap::new, Collectors.toList()));

        List<CommonVocabUnitDto> units = new ArrayList<>();
        for (Map.Entry<Integer, List<CommonVocab>> e : byUnit.entrySet()) {
            List<CommonVocab> list = e.getValue();
            int startRank = list.get(0).getRankOrder();
            int endRank = list.get(list.size() - 1).getRankOrder();
            String firstChar = list.get(0).getWord().substring(0, 1).toUpperCase();
            String lastChar = list.get(list.size() - 1).getWord().substring(0, 1).toUpperCase();
            String letterRange = firstChar.equals(lastChar) ? firstChar : (firstChar + "–" + lastChar);
            long mCount = list.stream().filter(c -> masteredIds.contains(c.getId())).count();
            units.add(new CommonVocabUnitDto(e.getKey(), startRank, endRank, letterRange, list.size(), mCount));
        }

        String qLow = q != null ? q.trim().toLowerCase() : "";
        String posLow = pos != null ? pos.trim().toLowerCase() : "";
        String letterUp = letter != null ? letter.trim().toUpperCase() : "";

        List<CommonVocab> filtered = all.stream()
                .filter(c -> unit == null || unit <= 0 || c.getUnitNumber().equals(unit))
                .filter(c -> qLow.isEmpty()
                        || c.getWord().toLowerCase().contains(qLow)
                        || c.getMeaningVi().toLowerCase().contains(qLow))
                .filter(c -> posLow.isEmpty()
                        || (c.getPartOfSpeech() != null && c.getPartOfSpeech().toLowerCase().contains(posLow)))
                .filter(c -> letterUp.isEmpty()
                        || c.getWord().toUpperCase().startsWith(letterUp))
                .filter(c -> unlearnedOnly == null || !unlearnedOnly || !masteredIds.contains(c.getId()))
                .toList();

        Set<String> savedWords = Set.of();
        if (userId != null && !filtered.isEmpty()) {
            List<String> lookup = filtered.stream().map(c -> c.getWord().toLowerCase()).distinct().toList();
            savedWords = userVocabRepository.findLowerWordsByUserIdAndWordIn(userId, lookup);
        }
        final Set<String> savedSet = savedWords;

        List<CommonVocabItemDto> items = filtered.stream()
                .map(c -> new CommonVocabItemDto(
                        c.getId(),
                        c.getRankOrder(),
                        c.getUnitNumber(),
                        c.getWord(),
                        c.getPartOfSpeech(),
                        c.getIpa(),
                        c.getMeaningVi(),
                        masteredIds.contains(c.getId()),
                        savedSet.contains(c.getWord().toLowerCase())
                ))
                .toList();

        return new CommonVocabOverviewDto(all.size(), masteredIds.size(), units, items);
    }

    @Transactional
    public boolean toggleCommonMastered(Long userId, Long commonVocabId) {
        if (!commonVocabRepository.existsById(commonVocabId)) {
            throw AppException.notFound("Không tìm thấy từ vựng");
        }
        UserCommonVocabProgress prog = commonProgressRepository
                .findByUserIdAndCommonVocabId(userId, commonVocabId)
                .orElseGet(() -> {
                    UserCommonVocabProgress n = new UserCommonVocabProgress();
                    n.setUserId(userId);
                    n.setCommonVocabId(commonVocabId);
                    n.setMastered(false);
                    return n;
                });
        prog.setMastered(!prog.isMastered());
        commonProgressRepository.save(prog);
        if (prog.isMastered() && userId != null) {
            activityService.recordStudyAction(userId, 1);
        }
        return prog.isMastered();
    }

    @Transactional
    public int addCommonUnitToFlashcards(Long userId, Integer unit) {
        List<CommonVocab> words = commonVocabRepository.findByUnitNumberOrderByRankOrderAsc(unit);
        if (words.isEmpty()) {
            throw AppException.notFound("Không tìm thấy Bài " + unit);
        }
        Set<String> existing = new HashSet<>(userVocabRepository.findLowerWordsByUserId(userId));

        List<UserVocab> toSave = new ArrayList<>();
        for (CommonVocab cw : words) {
            if (existing.contains(cw.getWord().toLowerCase())) continue;
            UserVocab uv = new UserVocab();
            uv.setUserId(userId);
            uv.setWord(cw.getWord());
            uv.setPartOfSpeech(cw.getPartOfSpeech());
            uv.setIpaUs(cw.getIpa());
            uv.setIpaUk(cw.getIpa());
            uv.setMeaningVi(cw.getMeaningVi());
            uv.setToeicTip("Thuộc bộ 1000 từ vựng TOEIC thông dụng nhất (Bài " + unit + " · #" + cw.getRankOrder() + ")");
            toSave.add(uv);
            existing.add(cw.getWord().toLowerCase());
        }
        return bulkPersistenceService.batchInsertUserVocab(toSave);
    }

    @Transactional(readOnly = true)
    public List<UserVocabDto> listNotebook(Long userId) {
        return userVocabRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(VocabService::toUserVocabDto).toList();
    }

    @Transactional(readOnly = true)
    public Page<UserVocabDto> listNotebookPage(Long userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        return userVocabRepository.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(safePage, safeSize))
                .map(VocabService::toUserVocabDto);
    }

    @Transactional(readOnly = true)
    public List<UserVocabDto> listDueFlashcards(Long userId) {
        return listDueFlashcards(userId, 80);
    }

    @Transactional(readOnly = true)
    public List<UserVocabDto> listDueFlashcards(Long userId, int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 500));
        return userVocabRepository.findByUserIdAndNextReviewAtLessThanEqualOrderByNextReviewAtAsc(
                        userId, Instant.now(), PageRequest.of(0, safeLimit)
                )
                .stream().map(VocabService::toUserVocabDto).toList();
    }

    @Transactional(readOnly = true)
    public VocabStatsDto getStats(Long userId) {
        Instant now = Instant.now();
        long total = userVocabRepository.countByUserId(userId);
        long due = userVocabRepository.countByUserIdAndNextReviewAtLessThanEqual(userId, now);
        long mastered = userVocabRepository.countByUserIdAndRepetitionsGreaterThanEqualAndIntervalDaysGreaterThanEqual(userId, 3, 14);
        return new VocabStatsDto(total, due, mastered, cacheService.getVocabEntryTotalCount());
    }

    @Transactional
    public UserVocabDto saveToNotebook(Long userId, SaveUserVocabRequest req) {
        String word = req.word().trim();
        UserVocab uv = userVocabRepository.findByUserIdAndWordIgnoreCase(userId, word)
                .orElseGet(() -> {
                    UserVocab n = new UserVocab();
                    n.setUserId(userId);
                    n.setWord(word);
                    return n;
                });

        if (req.vocabEntryId() != null) {
            uv.setVocabEntryId(req.vocabEntryId());
        }
        uv.setPartOfSpeech(req.partOfSpeech());
        uv.setCefrLevel(req.cefrLevel());
        uv.setIpaUs(req.ipaUs());
        uv.setIpaUk(req.ipaUk());
        uv.setMeaningVi(req.meaningVi().trim());
        uv.setExampleEn(req.exampleEn());
        uv.setExampleVi(req.exampleVi());
        uv.setCollocations(req.collocations());
        uv.setSynonyms(req.synonyms());
        uv.setAntonyms(req.antonyms());
        uv.setWordFamily(req.wordFamily());
        uv.setToeicTip(req.toeicTip());
        if (req.personalNote() != null) {
            uv.setPersonalNote(req.personalNote());
        }
        return toUserVocabDto(userVocabRepository.save(uv));
    }

    @Transactional
    public void deleteFromNotebook(Long userId, Long id) {
        UserVocab uv = userVocabRepository.findById(id)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy từ vựng trong sổ"));
        if (!uv.getUserId().equals(userId)) {
            throw AppException.forbidden("Bạn không có quyền xóa mục này");
        }
        userVocabRepository.delete(uv);
    }

    @Transactional
    public int clearNotebook(Long userId) {
        return userVocabRepository.deleteAllByUserId(userId);
    }

    /**
     * Flashcard review:
     * - quality < 3 ("Chưa nhớ"): keep due now and push to the end of the current review queue
     *   (listDueFlashcards orders by nextReviewAt ASC, so nextReviewAt = now places it last).
     * - quality >= 3 ("Đã thuộc"): mark permanently mastered so it no longer returns to the due queue.
     */
    @Transactional
    public UserVocabDto reviewFlashcard(Long userId, Long id, int quality) {
        UserVocab uv = userVocabRepository.findById(id)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy flashcard"));
        if (!uv.getUserId().equals(userId)) {
            throw AppException.forbidden("Bạn không có quyền ôn tập mục này");
        }

        Instant now = Instant.now();
        uv.setLastReviewedAt(now);

        if (quality < 3) {
            uv.setRepetitions(0);
            uv.setIntervalDays(0);
            uv.setNextReviewAt(now);
        } else {
            uv.setRepetitions(Math.max(3, uv.getRepetitions() + 1));
            uv.setIntervalDays(36500);
            uv.setNextReviewAt(now.plus(36500, ChronoUnit.DAYS));
        }

        UserVocab saved = userVocabRepository.save(uv);
        if (userId != null) {
            activityService.recordStudyAction(userId, 1);
        }
        return toUserVocabDto(saved);
    }

    public static VocabEntryDto toEntryDto(VocabEntry v, boolean saved) {
        return new VocabEntryDto(
                v.getId(), v.getTestId(), v.getPartNumber(), v.getQuestionNumber(),
                v.getWord(), v.getPartOfSpeech(), v.getCefrLevel(),
                v.getIpaUs(), v.getIpaUk(), v.getMeaningVi(),
                v.getExampleEn(), v.getExampleVi(), v.getCollocations(),
                v.getSynonyms(), v.getAntonyms(), v.getWordFamily(), v.getToeicTip(), saved
        );
    }

    public static UserVocabDto toUserVocabDto(UserVocab u) {
        return new UserVocabDto(
                u.getId(), u.getVocabEntryId(), u.getWord(), u.getPartOfSpeech(),
                u.getCefrLevel(), u.getIpaUs(), u.getIpaUk(), u.getMeaningVi(),
                u.getExampleEn(), u.getExampleVi(), u.getCollocations(),
                u.getSynonyms(), u.getAntonyms(), u.getWordFamily(), u.getToeicTip(),
                u.getPersonalNote(), u.getRepetitions(), u.getIntervalDays(), u.getEaseFactor(),
                u.getNextReviewAt(), u.getLastReviewedAt(), u.getCreatedAt()
        );
    }
}
