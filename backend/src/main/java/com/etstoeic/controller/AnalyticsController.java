package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.AnalyticsDtos.AnalyticsOverviewDto;
import com.etstoeic.security.UserPrincipal;
import com.etstoeic.service.AnalyticsService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {
    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/overview")
    public ApiResponse<AnalyticsOverviewDto> overview(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(analyticsService.getOverview(userId, guestToken));
    }
}
