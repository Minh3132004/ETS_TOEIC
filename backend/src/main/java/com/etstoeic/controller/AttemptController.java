package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.ExamDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.AttemptService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/attempts")
public class AttemptController {
    private final AttemptService attemptService;

    public AttemptController(AttemptService attemptService) {
        this.attemptService = attemptService;
    }

    @PostMapping
    public ApiResponse<AttemptSessionDto> start(
            @Valid @RequestBody StartAttemptRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String headerGuestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        String gt = req.guestToken() != null ? req.guestToken() : headerGuestToken;
        StartAttemptRequest merged = new StartAttemptRequest(
                req.testId(), req.mode(), req.selectedParts(), req.timeLimitSeconds(), gt
        );
        return ApiResponse.ok(attemptService.startAttempt(merged, userId));
    }

    @GetMapping
    public ApiResponse<List<AttemptSummaryDto>> history(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(attemptService.listHistory(userId, guestToken));
    }

    @GetMapping("/{attemptId}")
    public ApiResponse<AttemptSessionDto> resume(
            @PathVariable Long attemptId,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(attemptService.resumeAttempt(attemptId, userId, guestToken));
    }

    @PutMapping("/{attemptId}/draft")
    public ApiResponse<Void> saveDraft(
            @PathVariable Long attemptId,
            @RequestBody SaveDraftRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String headerGuestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        String gt = req.guestToken() != null ? req.guestToken() : headerGuestToken;
        SaveDraftRequest merged = new SaveDraftRequest(req.elapsedSeconds(), req.answers(), req.highlights(), gt);
        attemptService.saveDraft(attemptId, merged, userId);
        return ApiResponse.ok("Đã lưu nháp", null);
    }

    @PostMapping("/{attemptId}/submit")
    public ApiResponse<AttemptSummaryDto> submit(
            @PathVariable Long attemptId,
            @RequestBody SubmitAttemptRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String headerGuestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        String gt = req.guestToken() != null ? req.guestToken() : headerGuestToken;
        SubmitAttemptRequest merged = new SubmitAttemptRequest(req.elapsedSeconds(), req.answers(), req.highlights(), gt);
        return ApiResponse.ok("Đã nộp bài thành công", attemptService.submitAttempt(attemptId, merged, userId));
    }

    @GetMapping("/{attemptId}/review")
    public ApiResponse<AttemptReviewDto> review(
            @PathVariable Long attemptId,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(attemptService.getAttemptReview(attemptId, userId, guestToken));
    }
}
