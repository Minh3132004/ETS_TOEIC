package com.etstoeic.service;

import com.etstoeic.infrastructure.cache.StaticContentCacheService;
import com.etstoeic.infrastructure.persistence.BulkPersistenceService;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.TopicVocabDtos.*;
import com.etstoeic.entity.TopicVocab;
import com.etstoeic.entity.UserTopicVocabProgress;
import com.etstoeic.entity.UserVocab;
import com.etstoeic.repository.TopicVocabRepository;
import com.etstoeic.repository.TopicVocabRepository.TopicVocabMetaRow;
import com.etstoeic.repository.UserTopicVocabProgressRepository;
import com.etstoeic.repository.UserVocabRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class TopicVocabService {
    private final TopicVocabRepository topicVocabRepository;
    private final UserTopicVocabProgressRepository progressRepository;
    private final UserVocabRepository userVocabRepository;
    private final ActivityService activityService;
    private final StaticContentCacheService cacheService;
    private final BulkPersistenceService bulkPersistenceService;

    public TopicVocabService(
            TopicVocabRepository topicVocabRepository,
            UserTopicVocabProgressRepository progressRepository,
            UserVocabRepository userVocabRepository,
            ActivityService activityService,
            StaticContentCacheService cacheService,
            BulkPersistenceService bulkPersistenceService
    ) {
        this.topicVocabRepository = topicVocabRepository;
        this.progressRepository = progressRepository;
        this.userVocabRepository = userVocabRepository;
        this.activityService = activityService;
        this.cacheService = cacheService;
        this.bulkPersistenceService = bulkPersistenceService;
    }

    @Transactional(readOnly = true)
    public TopicVocabOverviewDto getOverview(
            String topicId,
            String band,
            String cefr,
            String q,
            Boolean unlearnedOnly,
            boolean includeItems,
            Long userId,
            String guestToken
    ) {
        List<TopicVocabMetaRow> metaRows = cacheService.getTopicVocabMeta();

        Set<Long> masteredIds = Set.of();
        if (userId != null) {
            masteredIds = progressRepository.findByUserIdAndMasteredTrue(userId).stream()
                    .map(UserTopicVocabProgress::getTopicVocabId)
                    .collect(Collectors.toSet());
        } else if (guestToken != null && !guestToken.isBlank()) {
            masteredIds = progressRepository.findByGuestTokenAndUserIdIsNullAndMasteredTrue(guestToken.trim()).stream()
                    .map(UserTopicVocabProgress::getTopicVocabId)
                    .collect(Collectors.toSet());
        }
        final Set<Long> masteredSet = masteredIds;

        // Build 25 topic summaries in canonical order from lightweight cached projection (zero examples_json load)
        Map<String, List<TopicVocabMetaRow>> byTopic = new LinkedHashMap<>();
        for (TopicVocabMetaRow tv : metaRows) {
            byTopic.computeIfAbsent(tv.topicId(), k -> new ArrayList<>()).add(tv);
        }

        List<TopicSummaryDto> topics = new ArrayList<>(byTopic.size());
        for (List<TopicVocabMetaRow> group : byTopic.values()) {
            TopicVocabMetaRow first = group.get(0);
            long mCount = group.stream().filter(c -> masteredSet.contains(c.id())).count();
            topics.add(new TopicSummaryDto(
                    first.topicId(),
                    first.topicOrder(),
                    first.topicTitleVi(),
                    first.topicTitleEn(),
                    group.size(),
                    mCount
            ));
        }

        if (!includeItems) {
            return new TopicVocabOverviewDto(metaRows.size(), masteredSet.size(), topics, List.of());
        }

        String topicNorm = topicId != null ? topicId.trim().toLowerCase() : "";
        String bandNorm = band != null ? band.trim() : "";
        String cefrNorm = cefr != null ? cefr.trim().toUpperCase() : "";
        String qNorm = q != null ? q.trim().toLowerCase() : "";

        List<TopicVocab> source = topicNorm.isEmpty()
                ? cacheService.getAllTopicVocab()
                : cacheService.getTopicVocabByTopic(topicNorm);

        List<TopicVocab> filteredEntities = source.stream()
                .filter(c -> bandNorm.isEmpty() || c.getTargetBand().equalsIgnoreCase(bandNorm))
                .filter(c -> cefrNorm.isEmpty() || (c.getCefrLevel() != null && c.getCefrLevel().equalsIgnoreCase(cefrNorm)))
                .filter(c -> {
                    if (qNorm.isEmpty()) return true;
                    return c.getWord().toLowerCase().contains(qNorm)
                            || c.getMeaningVi().toLowerCase().contains(qNorm)
                            || (c.getMnemonicTip() != null && c.getMnemonicTip().toLowerCase().contains(qNorm));
                })
                .filter(c -> unlearnedOnly == null || !unlearnedOnly || !masteredSet.contains(c.getId()))
                .toList();

        Set<String> savedWords = Set.of();
        if (userId != null && !filteredEntities.isEmpty()) {
            List<String> lookupWords = filteredEntities.stream()
                    .map(c -> c.getWord().toLowerCase())
                    .distinct()
                    .toList();
            savedWords = userVocabRepository.findLowerWordsByUserIdAndWordIn(userId, lookupWords);
        }
        final Set<String> savedSet = savedWords;

        List<TopicVocabItemDto> items = filteredEntities.stream()
                .map(c -> new TopicVocabItemDto(
                        c.getId(),
                        c.getSourceId(),
                        c.getSortOrder(),
                        c.getWord(),
                        c.getIpa(),
                        c.getPartOfSpeech(),
                        c.getMeaningVi(),
                        c.getTopicId(),
                        c.getTopicTitleVi(),
                        c.getTopicTitleEn(),
                        c.getTargetBand(),
                        c.getCefrLevel(),
                        c.getExamples(),
                        c.getMnemonicTip(),
                        c.getParaphrasePair(),
                        masteredSet.contains(c.getId()),
                        savedSet.contains(c.getWord().toLowerCase())
                ))
                .toList();

        return new TopicVocabOverviewDto(metaRows.size(), masteredSet.size(), topics, items);
    }

    @Transactional
    public boolean toggleMastered(Long topicVocabId, Long userId, String guestToken) {
        if (userId == null && (guestToken == null || guestToken.isBlank())) {
            throw AppException.badRequest("Thiếu thông tin người dùng hoặc phiên khách");
        }
        if (!topicVocabRepository.existsById(topicVocabId)) {
            throw AppException.notFound("Không tìm thấy từ vựng");
        }
        Optional<UserTopicVocabProgress> existing = userId != null
                ? progressRepository.findByUserIdAndTopicVocabId(userId, topicVocabId)
                : progressRepository.findByGuestTokenAndUserIdIsNullAndTopicVocabId(guestToken.trim(), topicVocabId);

        UserTopicVocabProgress prog = existing.orElseGet(() -> {
            UserTopicVocabProgress n = new UserTopicVocabProgress();
            n.setUserId(userId);
            n.setGuestToken(userId == null ? guestToken.trim() : null);
            n.setTopicVocabId(topicVocabId);
            n.setMastered(false);
            return n;
        });
        prog.setMastered(!prog.isMastered());
        prog.setUpdatedAt(Instant.now());
        progressRepository.save(prog);
        if (prog.isMastered() && userId != null) {
            activityService.recordStudyAction(userId, 1);
        }
        return prog.isMastered();
    }

    @Transactional
    public int addTopicToFlashcards(Long userId, String topicId) {
        if (userId == null) {
            throw AppException.unauthorized("Vui lòng đăng nhập để lưu bộ từ vào Sổ từ vựng");
        }
        String norm = topicId != null ? topicId.trim().toLowerCase() : "";
        List<TopicVocab> words = cacheService.getTopicVocabByTopic(norm);
        if (words.isEmpty()) {
            throw AppException.notFound("Không tìm thấy chủ đề từ vựng");
        }
        Set<String> existing = new HashSet<>(userVocabRepository.findLowerWordsByUserId(userId));

        List<UserVocab> toSave = new ArrayList<>();
        for (TopicVocab tv : words) {
            String key = tv.getWord().toLowerCase();
            if (existing.contains(key)) continue;
            UserVocab uv = new UserVocab();
            uv.setUserId(userId);
            uv.setWord(tv.getWord());
            uv.setPartOfSpeech(tv.getPartOfSpeech());
            uv.setCefrLevel(tv.getCefrLevel());
            uv.setIpaUs(tv.getIpa());
            uv.setIpaUk(tv.getIpa());
            uv.setMeaningVi(tv.getMeaningVi());
            if (tv.getExamples() != null && !tv.getExamples().isEmpty()) {
                uv.setExampleEn(tv.getExamples().get(0));
            }
            if (tv.getMnemonicTip() != null && !tv.getMnemonicTip().isBlank()) {
                uv.setToeicTip(tv.getMnemonicTip());
            } else {
                uv.setToeicTip("Chủ đề: " + tv.getTopicTitleVi() + (tv.getCefrLevel() != null && !tv.getCefrLevel().isBlank() ? " · " + tv.getCefrLevel() : ""));
            }
            toSave.add(uv);
            existing.add(key);
        }
        return bulkPersistenceService.batchInsertUserVocab(toSave);
    }
}
