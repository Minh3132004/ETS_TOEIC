package com.etstoeic.service;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.TopicVocabDtos.*;
import com.etstoeic.entity.TopicVocab;
import com.etstoeic.entity.UserTopicVocabProgress;
import com.etstoeic.entity.UserVocab;
import com.etstoeic.repository.TopicVocabRepository;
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

    public TopicVocabService(
            TopicVocabRepository topicVocabRepository,
            UserTopicVocabProgressRepository progressRepository,
            UserVocabRepository userVocabRepository,
            ActivityService activityService
    ) {
        this.topicVocabRepository = topicVocabRepository;
        this.progressRepository = progressRepository;
        this.userVocabRepository = userVocabRepository;
        this.activityService = activityService;
    }

    @Transactional(readOnly = true)
    public TopicVocabOverviewDto getOverview(
            String topicId,
            String band,
            String cefr,
            String q,
            Boolean unlearnedOnly,
            Long userId,
            String guestToken
    ) {
        List<TopicVocab> all = topicVocabRepository.findAllByOrderByTopicOrderAscSortOrderAsc();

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

        Set<String> savedWords = userId != null
                ? userVocabRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                        .map(uv -> uv.getWord().toLowerCase())
                        .collect(Collectors.toSet())
                : Set.of();

        // Build 25 topic summaries in canonical order
        Map<String, List<TopicVocab>> byTopic = new LinkedHashMap<>();
        for (TopicVocab tv : all) {
            byTopic.computeIfAbsent(tv.getTopicId(), k -> new ArrayList<>()).add(tv);
        }

        List<TopicSummaryDto> topics = new ArrayList<>(byTopic.size());
        for (List<TopicVocab> group : byTopic.values()) {
            TopicVocab first = group.get(0);
            long mCount = group.stream().filter(c -> masteredSet.contains(c.getId())).count();
            topics.add(new TopicSummaryDto(
                    first.getTopicId(),
                    first.getTopicOrder(),
                    first.getTopicTitleVi(),
                    first.getTopicTitleEn(),
                    group.size(),
                    mCount
            ));
        }

        String topicNorm = topicId != null ? topicId.trim().toLowerCase() : "";
        String bandNorm = band != null ? band.trim() : "";
        String cefrNorm = cefr != null ? cefr.trim().toUpperCase() : "";
        String qNorm = q != null ? q.trim().toLowerCase() : "";

        List<TopicVocabItemDto> items = all.stream()
                .filter(c -> topicNorm.isEmpty() || c.getTopicId().equalsIgnoreCase(topicNorm))
                .filter(c -> bandNorm.isEmpty() || c.getTargetBand().equalsIgnoreCase(bandNorm))
                .filter(c -> cefrNorm.isEmpty() || (c.getCefrLevel() != null && c.getCefrLevel().equalsIgnoreCase(cefrNorm)))
                .filter(c -> {
                    if (qNorm.isEmpty()) return true;
                    return c.getWord().toLowerCase().contains(qNorm)
                            || c.getMeaningVi().toLowerCase().contains(qNorm)
                            || (c.getMnemonicTip() != null && c.getMnemonicTip().toLowerCase().contains(qNorm));
                })
                .filter(c -> unlearnedOnly == null || !unlearnedOnly || !masteredSet.contains(c.getId()))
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
                        savedWords.contains(c.getWord().toLowerCase())
                ))
                .toList();

        return new TopicVocabOverviewDto(all.size(), masteredSet.size(), topics, items);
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
        List<TopicVocab> words = topicVocabRepository.findAllByOrderByTopicOrderAscSortOrderAsc().stream()
                .filter(tv -> tv.getTopicId().equalsIgnoreCase(topicId))
                .toList();
        if (words.isEmpty()) {
            throw AppException.notFound("Không tìm thấy chủ đề từ vựng");
        }
        Set<String> existing = userVocabRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(uv -> uv.getWord().toLowerCase())
                .collect(Collectors.toSet());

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
        if (!toSave.isEmpty()) {
            userVocabRepository.saveAll(toSave);
        }
        return toSave.size();
    }
}
