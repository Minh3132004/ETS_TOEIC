package com.etstoeic.performance;

import com.etstoeic.config.CacheConfig;
import com.etstoeic.service.AuthService;
import org.junit.jupiter.api.Test;
import org.springframework.cache.CacheManager;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class CacheAndMigrationContractTest {

    @Test
    void cacheManagerDefinesAllBoundedCaches() {
        CacheConfig cfg = new CacheConfig();
        CacheManager cm = cfg.cacheManager();
        String[] expected = {
                CacheConfig.COLLECTIONS,
                CacheConfig.PUBLISHED_TESTS,
                CacheConfig.EXAM_PAPER,
                CacheConfig.QUESTION_NUMBER_MAP,
                CacheConfig.GRAMMAR_SUMMARIES,
                CacheConfig.GRAMMAR_LESSON,
                CacheConfig.ROADMAP_LESSON_SUMMARIES,
                CacheConfig.ROADMAP_CHECKPOINT_SUMMARIES,
                CacheConfig.ROADMAP_LESSON,
                CacheConfig.ROADMAP_CHECKPOINT,
                CacheConfig.TOPIC_VOCAB_META,
                CacheConfig.TOPIC_VOCAB_BY_TOPIC,
                CacheConfig.TOPIC_VOCAB_ALL,
                CacheConfig.COMMON_VOCAB_1000,
                CacheConfig.VOCAB_ENTRY_TOTAL_COUNT,
                CacheConfig.DICTATION_PART_COUNTS,
                CacheConfig.DICTATION_PART_SEGMENTS
        };
        for (String name : expected) {
            assertNotNull(cm.getCache(name), "Missing expected cache: " + name);
        }
    }

    @Test
    void flywayV11DefinesMaterializedViewsAndTrigramIndexes() throws Exception {
        Path sqlPath = Path.of("src/main/resources/db/migration/V11__vocab_dictionary_optimization.sql");
        assertTrue(Files.exists(sqlPath), "V11 migration must exist");
        String sql = Files.readString(sqlPath);
        assertTrue(sql.contains("CREATE EXTENSION IF NOT EXISTS pg_trgm"));
        assertTrue(sql.contains("CREATE MATERIALIZED VIEW IF NOT EXISTS mv_vocab_by_year"));
        assertTrue(sql.contains("CREATE MATERIALIZED VIEW IF NOT EXISTS mv_vocab_canonical"));
        assertTrue(sql.contains("CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_vocab_by_year_key"));
        assertTrue(sql.contains("CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_vocab_canonical_word"));
        assertTrue(sql.contains("gin_trgm_ops"));
    }

    @Test
    void flywayV12DefinesRefreshTokensStore() throws Exception {
        Path sqlPath = Path.of("src/main/resources/db/migration/V12__refresh_tokens.sql");
        assertTrue(Files.exists(sqlPath), "V12 migration must exist");
        String sql = Files.readString(sqlPath);
        assertTrue(sql.contains("CREATE TABLE IF NOT EXISTS refresh_tokens"));
        assertTrue(sql.contains("token_hash"));
        assertTrue(sql.contains("family_id"));
        assertTrue(sql.contains("revoked_at"));
        assertTrue(sql.contains("replaced_by_hash"));
    }

    @Test
    void getProfileIsReadOnlyTransactional() throws Exception {
        Method m = AuthService.class.getMethod("getProfile", Long.class, String.class);
        Transactional tx = m.getAnnotation(Transactional.class);
        assertNotNull(tx);
        assertTrue(tx.readOnly(), "GET /auth/me must run read-only without guest-claim writes");
    }
}
