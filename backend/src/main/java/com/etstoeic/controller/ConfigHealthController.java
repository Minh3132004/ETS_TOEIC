package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.config.SharedConfigLoader;
import com.etstoeic.service.MediaStorageService;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class ConfigHealthController {
    private final SharedConfigLoader sharedConfigLoader;
    private final MediaStorageService mediaStorageService;

    public ConfigHealthController(SharedConfigLoader sharedConfigLoader, MediaStorageService mediaStorageService) {
        this.sharedConfigLoader = sharedConfigLoader;
        this.mediaStorageService = mediaStorageService;
    }

    @GetMapping("/health")
    public ApiResponse<Map<String, Object>> health() {
        return ApiResponse.ok(Map.of(
                "status", "UP",
                "service", "ets-toeic-backend",
                "r2Enabled", mediaStorageService.isR2PublicEnabled(),
                "time", Instant.now().toString()
        ));
    }

    @GetMapping("/config/shared")
    public ApiResponse<Map<String, JsonNode>> sharedConfig() {
        return ApiResponse.ok(sharedConfigLoader.getAllSharedConfig());
    }
}
