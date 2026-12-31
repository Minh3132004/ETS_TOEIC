package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.TopicVocabDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.TopicVocabService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/vocab/topics")
public class TopicVocabController {
    private final TopicVocabService topicVocabService;

    public TopicVocabController(TopicVocabService topicVocabService) {
        this.topicVocabService = topicVocabService;
    }

    @GetMapping
    public ApiResponse<TopicVocabOverviewDto> listTopics(
            @RequestParam(required = false) String topic,
            @RequestParam(required = false) String band,
            @RequestParam(required = false) String cefr,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean unlearnedOnly,
            @RequestParam(defaultValue = "true") boolean includeItems,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(topicVocabService.getOverview(topic, band, cefr, q, unlearnedOnly, includeItems, userId, guestToken));
    }

    @PostMapping("/{id}/toggle-mastered")
    public ApiResponse<Map<String, Object>> toggleMastered(
            @PathVariable Long id,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        boolean mastered = topicVocabService.toggleMastered(id, userId, guestToken);
        return ApiResponse.ok(Map.of("id", id, "mastered", mastered));
    }

    @PostMapping("/{topicId}/add-flashcards")
    public ApiResponse<Map<String, Object>> addTopicToFlashcards(
            @PathVariable String topicId,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        int added = topicVocabService.addTopicToFlashcards(userId, topicId);
        return ApiResponse.ok("Đã thêm " + added + " từ mới vào Sổ từ của tôi", Map.of("topicId", topicId, "addedCount", added));
    }
}
