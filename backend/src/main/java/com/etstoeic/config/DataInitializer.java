package com.etstoeic.config;

import com.etstoeic.entity.CommonVocab;
import com.etstoeic.entity.User;
import com.etstoeic.repository.CommonVocabRepository;
import com.etstoeic.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

@Component
public class DataInitializer implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepository;
    private final CommonVocabRepository commonVocabRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper;
    private final String adminEmail;
    private final String adminPassword;
    private final String adminFullName;
    private final Path sharedConfigDir;

    public DataInitializer(
            UserRepository userRepository,
            CommonVocabRepository commonVocabRepository,
            PasswordEncoder passwordEncoder,
            ObjectMapper objectMapper,
            @Value("${app.admin.email:admin@etstoeic.local}") String adminEmail,
            @Value("${app.admin.password:ChangeMeAdmin@2026!}") String adminPassword,
            @Value("${app.admin.full-name:ETS TOEIC Administrator}") String adminFullName,
            @Value("${app.shared-config-dir:../shared/config}") String sharedConfigDir
    ) {
        this.userRepository = userRepository;
        this.commonVocabRepository = commonVocabRepository;
        this.passwordEncoder = passwordEncoder;
        this.objectMapper = objectMapper;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.adminFullName = adminFullName;
        this.sharedConfigDir = Path.of(sharedConfigDir).toAbsolutePath().normalize();
    }

    @Override
    public void run(String... args) {
        seedAdmin();
        seedCommon1000();
    }

    private void seedAdmin() {
        if (!userRepository.existsByEmailIgnoreCase(adminEmail)) {
            User admin = new User();
            admin.setEmail(adminEmail.toLowerCase());
            admin.setPasswordHash(passwordEncoder.encode(adminPassword));
            admin.setFullName(adminFullName);
            admin.setRole("ADMIN");
            admin.setTargetScore(990);
            admin.setEnabled(true);
            userRepository.save(admin);
            log.info("Seeded default ADMIN user: {}", adminEmail);
        }
    }

    private void seedCommon1000() {
        if (commonVocabRepository.count() >= 1000) {
            return;
        }
        Path jsonFile = sharedConfigDir.resolve("toeic-1000-common.json");
        if (!Files.exists(jsonFile)) {
            log.warn("Common 1000 vocab file not found at {}", jsonFile);
            return;
        }
        try {
            JsonNode arr = objectMapper.readTree(Files.readString(jsonFile));
            if (!arr.isArray()) return;
            commonVocabRepository.deleteAllInBatch();
            List<CommonVocab> batch = new ArrayList<>(1000);
            for (JsonNode n : arr) {
                CommonVocab cv = new CommonVocab();
                cv.setRankOrder(n.path("rank").asInt());
                cv.setUnitNumber(n.path("unit").asInt());
                cv.setWord(n.path("word").asText());
                cv.setPartOfSpeech(n.path("partOfSpeech").asText(""));
                cv.setIpa(n.path("ipa").asText(""));
                cv.setMeaningVi(n.path("meaningVi").asText(""));
                batch.add(cv);
            }
            commonVocabRepository.saveAll(batch);
            log.info("Seeded {} common TOEIC vocabulary words into PostgreSQL.", batch.size());
        } catch (Exception e) {
            log.error("Failed to seed 1000 common TOEIC vocabulary words", e);
        }
    }
}
