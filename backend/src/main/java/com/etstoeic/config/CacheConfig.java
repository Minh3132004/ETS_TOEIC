package com.etstoeic.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.cache.support.SimpleCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.List;

/**
 * Bounded Caffeine caches sized explicitly for the 384MB production JVM heap.
 * Total worst-case memory footprint across all caches stays under ~10MB.
 */
@Configuration
@EnableCaching
public class CacheConfig {
    public static final String COLLECTIONS = "collections";
    public static final String PUBLISHED_TESTS = "publishedTests";
    public static final String EXAM_PAPER = "examPaper";
    public static final String QUESTION_NUMBER_MAP = "questionNumberMap";
    public static final String GRAMMAR_SUMMARIES = "grammarSummaries";
    public static final String GRAMMAR_LESSON = "grammarLesson";
    public static final String ROADMAP_LESSON_SUMMARIES = "roadmapLessonSummaries";
    public static final String ROADMAP_CHECKPOINT_SUMMARIES = "roadmapCheckpointSummaries";
    public static final String ROADMAP_LESSON = "roadmapLesson";
    public static final String ROADMAP_CHECKPOINT = "roadmapCheckpoint";
    public static final String TOPIC_VOCAB_META = "topicVocabMeta";
    public static final String TOPIC_VOCAB_BY_TOPIC = "topicVocabByTopic";
    public static final String TOPIC_VOCAB_ALL = "topicVocabAll";
    public static final String COMMON_VOCAB_1000 = "commonVocab1000";
    public static final String VOCAB_ENTRY_TOTAL_COUNT = "vocabEntryTotalCount";
    public static final String DICTATION_PART_COUNTS = "dictationPartCounts";
    public static final String DICTATION_PART_SEGMENTS = "dictationPartSegments";

    @Bean
    public CacheManager cacheManager() {
        SimpleCacheManager manager = new SimpleCacheManager();
        manager.setCaches(List.of(
                buildCache(COLLECTIONS, 4, Duration.ofHours(6)),
                buildCache(PUBLISHED_TESTS, 20, Duration.ofHours(6)),
                buildCache(EXAM_PAPER, 20, Duration.ofMinutes(30)),
                buildCache(QUESTION_NUMBER_MAP, 100, Duration.ofHours(6)),
                buildCache(GRAMMAR_SUMMARIES, 2, Duration.ofHours(12)),
                buildCache(GRAMMAR_LESSON, 40, Duration.ofHours(1)),
                buildCache(ROADMAP_LESSON_SUMMARIES, 2, Duration.ofHours(12)),
                buildCache(ROADMAP_CHECKPOINT_SUMMARIES, 2, Duration.ofHours(12)),
                buildCache(ROADMAP_LESSON, 20, Duration.ofHours(6)),
                buildCache(ROADMAP_CHECKPOINT, 6, Duration.ofHours(6)),
                buildCache(TOPIC_VOCAB_META, 2, Duration.ofHours(12)),
                buildCache(TOPIC_VOCAB_BY_TOPIC, 30, Duration.ofHours(6)),
                buildCache(TOPIC_VOCAB_ALL, 2, Duration.ofMinutes(30)),
                buildCache(COMMON_VOCAB_1000, 2, Duration.ofHours(12)),
                buildCache(VOCAB_ENTRY_TOTAL_COUNT, 2, Duration.ofHours(6)),
                buildCache(DICTATION_PART_COUNTS, 100, Duration.ofHours(6)),
                buildCache(DICTATION_PART_SEGMENTS, 40, Duration.ofMinutes(30))
        ));
        manager.initializeCaches();
        return manager;
    }

    private static CaffeineCache buildCache(String name, long maxSize, Duration ttl) {
        return new CaffeineCache(
                name,
                Caffeine.newBuilder()
                        .maximumSize(maxSize)
                        .expireAfterWrite(ttl)
                        .recordStats()
                        .build()
        );
    }
}
