package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.config.SharedConfigLoader;
import com.etstoeic.infrastructure.storage.MediaStorageService;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class ConfigHealthController {
    private static final Logger log = LoggerFactory.getLogger(ConfigHealthController.class);

    private final SharedConfigLoader sharedConfigLoader;
    private final MediaStorageService mediaStorageService;
    private final JdbcTemplate jdbcTemplate;

    public ConfigHealthController(
            SharedConfigLoader sharedConfigLoader,
            MediaStorageService mediaStorageService,
            JdbcTemplate jdbcTemplate
    ) {
        this.sharedConfigLoader = sharedConfigLoader;
        this.mediaStorageService = mediaStorageService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/health")
    public ResponseEntity<ApiResponse<Map<String, Object>>> health() {
        try {
            Integer ping = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            if (ping == null || ping != 1) {
                throw new IllegalStateException("Unexpected DB ping response: " + ping);
            }
            return ResponseEntity.ok(ApiResponse.ok(Map.of(
                    "status", "UP",
                    "db", "UP",
                    "service", "ets-toeic-backend",
                    "r2Enabled", mediaStorageService.isR2PublicEnabled(),
                    "time", Instant.now().toString()
            )));
        } catch (Exception ex) {
            log.error("Healthcheck DB probe failed", ex);
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(ApiResponse.error("Database connectivity check failed"));
        }
    }

    @GetMapping("/config/shared")
    public ApiResponse<Map<String, JsonNode>> sharedConfig() {
        return ApiResponse.ok(sharedConfigLoader.getAllSharedConfig());
    }
}
