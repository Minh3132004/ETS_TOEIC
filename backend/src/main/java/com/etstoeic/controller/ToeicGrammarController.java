package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.ToeicGrammarDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.ToeicGrammarService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/grammar/roadmap")
public class ToeicGrammarController {
    private final ToeicGrammarService toeicGrammarService;

    public ToeicGrammarController(ToeicGrammarService toeicGrammarService) {
        this.toeicGrammarService = toeicGrammarService;
    }

    @GetMapping
    public ApiResponse<RoadmapOverviewDto> overview(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(toeicGrammarService.getOverview(userId, guestToken));
    }

    @GetMapping("/lessons/{slug}")
    public ApiResponse<RoadmapLessonDetailDto> lesson(
            @PathVariable String slug,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(toeicGrammarService.getLesson(slug, userId, guestToken));
    }

    @GetMapping("/checkpoints/{stageKey}")
    public ApiResponse<RoadmapCheckpointDetailDto> checkpoint(
            @PathVariable String stageKey,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(toeicGrammarService.getCheckpoint(stageKey, userId, guestToken));
    }

    @PostMapping("/progress")
    public ApiResponse<RoadmapProgressResultDto> saveProgress(
            @Valid @RequestBody SaveRoadmapProgressRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(toeicGrammarService.saveProgress(req, userId, guestToken));
    }
}
