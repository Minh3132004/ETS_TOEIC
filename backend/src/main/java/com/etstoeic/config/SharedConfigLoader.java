package com.etstoeic.config;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Single-source-of-truth loader for lightweight shared JSON contracts in /shared/contracts.
 * Both Backend (Spring Boot) and Frontend (React TS) consume the exact same
 * TOEIC scoring tables, app constants, and Phation design tokens (~8.6 KB total).
 */
@Component
public class SharedConfigLoader {
    private static final Logger log = LoggerFactory.getLogger(SharedConfigLoader.class);

    private final ObjectMapper objectMapper;
    private final Path sharedDir;

    private JsonNode toeicScoring;
    private JsonNode appConstants;
    private JsonNode designTokens;
    private List<Integer> listeningScale = new ArrayList<>();
    private List<Integer> readingScale = new ArrayList<>();

    public SharedConfigLoader(
            ObjectMapper objectMapper,
            @Value("${app.shared-contracts-dir:../shared/contracts}") String sharedContractsDir
    ) {
        this.objectMapper = objectMapper;
        this.sharedDir = Path.of(sharedContractsDir).toAbsolutePath().normalize();
    }

    @PostConstruct
    public void load() throws IOException {
        log.info("Loading shared definitions from: {}", sharedDir);
        this.toeicScoring = readJson("toeic-scoring.json");
        this.appConstants = readJson("app-constants.json");
        this.designTokens = readJson("design-tokens.json");

        listeningScale = parseIntArray(toeicScoring.path("scoreConversion").path("listening"));
        readingScale = parseIntArray(toeicScoring.path("scoreConversion").path("reading"));
        log.info("Loaded ETS TOEIC scoring scales: listening={}, reading={}", listeningScale.size(), readingScale.size());
    }

    private JsonNode readJson(String filename) throws IOException {
        Path p = sharedDir.resolve(filename);
        if (!Files.exists(p)) {
            throw new IOException("Shared config file not found: " + p);
        }
        return objectMapper.readTree(Files.readString(p));
    }

    private List<Integer> parseIntArray(JsonNode node) {
        List<Integer> list = new ArrayList<>();
        if (node.isArray()) {
            node.forEach(n -> list.add(n.asInt()));
        }
        return list;
    }

    public int convertListeningScore(int correctCount) {
        int clamped = Math.max(0, Math.min(correctCount, listeningScale.size() - 1));
        return listeningScale.isEmpty() ? clamped * 5 : listeningScale.get(clamped);
    }

    public int convertReadingScore(int correctCount) {
        int clamped = Math.max(0, Math.min(correctCount, readingScale.size() - 1));
        return readingScale.isEmpty() ? clamped * 5 : readingScale.get(clamped);
    }

    public Map<String, JsonNode> getAllSharedConfig() {
        return Map.of(
                "scoring", toeicScoring,
                "constants", appConstants,
                "tokens", designTokens
        );
    }

    public JsonNode getToeicScoring() {
        return toeicScoring;
    }

    public JsonNode getAppConstants() {
        return appConstants;
    }
}
