package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.ExamDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.TestCatalogService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class TestCatalogController {
    private final TestCatalogService catalogService;

    public TestCatalogController(TestCatalogService catalogService) {
        this.catalogService = catalogService;
    }

    @GetMapping("/collections")
    public ApiResponse<List<CollectionDto>> collections() {
        return ApiResponse.ok(catalogService.listCollections());
    }

    @GetMapping("/tests")
    public ApiResponse<List<TestSummaryDto>> tests(
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Boolean hasAudioOnly,
            @RequestParam(required = false) String q,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(catalogService.listTests(year, hasAudioOnly, q, userId, guestToken));
    }

    @GetMapping("/tests/{slugOrId}")
    public ApiResponse<TestSummaryDto> testDetail(
            @PathVariable String slugOrId,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(catalogService.getTestSummary(slugOrId, userId, guestToken));
    }
}
