package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.GrammarDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.GrammarService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/grammar")
public class GrammarController {
    private final GrammarService grammarService;

    public GrammarController(GrammarService grammarService) {
        this.grammarService = grammarService;
    }

    @GetMapping("/lessons")
    public ApiResponse<GrammarOverviewDto> listLessons(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String cefr,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean uncompletedOnly,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(grammarService.getOverview(category, cefr, q, uncompletedOnly, userId, guestToken));
    }

    @GetMapping("/lessons/{slug}")
    public ApiResponse<GrammarLessonDetailDto> getLesson(
            @PathVariable String slug,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(grammarService.getLesson(slug, userId, guestToken));
    }

    @PostMapping("/progress")
    public ApiResponse<GrammarProgressResultDto> saveProgress(
            @Valid @RequestBody SaveGrammarProgressRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(grammarService.saveProgress(req, userId, guestToken));
    }
}
