package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.AnalyticsDtos.ActivityHeatmapDto;
import com.etstoeic.dto.AnalyticsDtos.AnalyticsOverviewDto;
import com.etstoeic.security.UserPrincipal;
import com.etstoeic.service.ActivityService;
import com.etstoeic.service.AnalyticsService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {
    private final AnalyticsService analyticsService;
    private final ActivityService activityService;

    public AnalyticsController(AnalyticsService analyticsService, ActivityService activityService) {
        this.analyticsService = analyticsService;
        this.activityService = activityService;
    }

    @GetMapping("/overview")
    public ApiResponse<AnalyticsOverviewDto> overview(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        if (userId != null) {
            activityService.recordDailyCheckIn(userId);
        }
        return ApiResponse.ok(analyticsService.getOverview(userId, guestToken));
    }

    @GetMapping("/activity")
    public ApiResponse<ActivityHeatmapDto> activity(
            @RequestParam(required = false) Integer year,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        if (userId != null) {
            activityService.recordDailyCheckIn(userId);
        }
        return ApiResponse.ok(activityService.getHeatmap(userId, year));
    }

    @PostMapping("/checkin")
    public ApiResponse<Void> checkin(@AuthenticationPrincipal UserPrincipal user) {
        if (user != null) {
            activityService.recordDailyCheckIn(user.id());
        }
        return ApiResponse.ok(null);
    }
}
