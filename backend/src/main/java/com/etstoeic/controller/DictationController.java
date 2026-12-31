package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.DictationDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.DictationService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/dictation")
public class DictationController {
    private final DictationService dictationService;

    public DictationController(DictationService dictationService) {
        this.dictationService = dictationService;
    }

    @GetMapping("/tests")
    public ApiResponse<List<DictationTestSummaryDto>> listTests(
            @RequestParam(required = false) Integer year,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(dictationService.listDictationTests(year, userId, guestToken));
    }

    @GetMapping("/tests/{slugOrId}")
    public ApiResponse<DictationTestDetailDto> getTest(
            @PathVariable String slugOrId,
            @RequestParam(required = false) Integer part,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(dictationService.getTestDictation(slugOrId, part, userId, guestToken));
    }

    @PostMapping("/progress")
    public ApiResponse<DictationProgressResultDto> saveProgress(
            @Valid @RequestBody SaveDictationProgressRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(dictationService.saveProgress(req, userId, guestToken));
    }
}
