package com.etstoeic.config;

import com.etstoeic.entity.CommonVocab;
import com.etstoeic.entity.GrammarLesson;
import com.etstoeic.entity.ToeicGrammarCheckpoint;
import com.etstoeic.entity.ToeicGrammarLesson;
import com.etstoeic.entity.TopicVocab;
import com.etstoeic.entity.User;
import com.etstoeic.repository.CommonVocabRepository;
import com.etstoeic.repository.GrammarLessonRepository;
import com.etstoeic.repository.ToeicGrammarCheckpointRepository;
import com.etstoeic.repository.ToeicGrammarLessonRepository;
import com.etstoeic.repository.TopicVocabRepository;
import com.etstoeic.repository.UserRepository;
import com.fasterxml.jackson.core.type.TypeReference;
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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Component
public class DataInitializer implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepository;
    private final CommonVocabRepository commonVocabRepository;
    private final GrammarLessonRepository grammarLessonRepository;
    private final TopicVocabRepository topicVocabRepository;
    private final ToeicGrammarLessonRepository toeicGrammarLessonRepository;
    private final ToeicGrammarCheckpointRepository toeicGrammarCheckpointRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper;
    private final String adminEmail;
    private final String adminPassword;
    private final String adminFullName;
    private final Path seedsDir;

    public DataInitializer(
            UserRepository userRepository,
            CommonVocabRepository commonVocabRepository,
            GrammarLessonRepository grammarLessonRepository,
            TopicVocabRepository topicVocabRepository,
            ToeicGrammarLessonRepository toeicGrammarLessonRepository,
            ToeicGrammarCheckpointRepository toeicGrammarCheckpointRepository,
            PasswordEncoder passwordEncoder,
            ObjectMapper objectMapper,
            @Value("${app.admin.email:admin@etstoeic.local}") String adminEmail,
            @Value("${app.admin.password:ChangeMeAdmin@2026!}") String adminPassword,
            @Value("${app.admin.full-name:ETS TOEIC Administrator}") String adminFullName,
            @Value("${app.seeds-dir:seeds}") String seedsDir
    ) {
        this.userRepository = userRepository;
        this.commonVocabRepository = commonVocabRepository;
        this.grammarLessonRepository = grammarLessonRepository;
        this.topicVocabRepository = topicVocabRepository;
        this.toeicGrammarLessonRepository = toeicGrammarLessonRepository;
        this.toeicGrammarCheckpointRepository = toeicGrammarCheckpointRepository;
        this.passwordEncoder = passwordEncoder;
        this.objectMapper = objectMapper;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.adminFullName = adminFullName;
        Path resolved = Path.of(seedsDir).toAbsolutePath().normalize();
        if (!Files.exists(resolved) && Files.exists(Path.of("backend/seeds"))) {
            resolved = Path.of("backend/seeds").toAbsolutePath().normalize();
        }
        this.seedsDir = resolved;
    }

    @Override
    public void run(String... args) {
        seedAdmin();
        seedCommon1000();
        seedGrammarLessons();
        seedTopicVocab();
        seedToeicGrammarRoadmap();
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
        Path jsonFile = seedsDir.resolve("toeic-1000-common.json");
        if (!Files.exists(jsonFile)) {
            log.warn("Common 1000 vocab file not found at {}", jsonFile);
            return;
        }
        try {
            JsonNode arr = objectMapper.readTree(Files.readString(jsonFile));
            if (!arr.isArray() || arr.isEmpty()) return;

            List<CommonVocab> existing = commonVocabRepository.findAll();
            Map<Integer, CommonVocab> byRank = new HashMap<>(Math.max(16, existing.size() * 2));
            for (CommonVocab cv : existing) {
                byRank.put(cv.getRankOrder(), cv);
            }

            List<CommonVocab> toSave = new ArrayList<>();
            int inserted = 0;
            int updated = 0;
            for (JsonNode n : arr) {
                int rank = n.path("rank").asInt();
                int unit = n.path("unit").asInt();
                String word = n.path("word").asText();
                String pos = n.path("partOfSpeech").asText("");
                String ipa = n.path("ipa").asText("");
                String meaningVi = n.path("meaningVi").asText("");

                CommonVocab cv = byRank.get(rank);
                if (cv == null) {
                    cv = new CommonVocab();
                    cv.setRankOrder(rank);
                    cv.setUnitNumber(unit);
                    cv.setWord(word);
                    cv.setPartOfSpeech(pos);
                    cv.setIpa(ipa);
                    cv.setMeaningVi(meaningVi);
                    toSave.add(cv);
                    inserted++;
                } else if (!Objects.equals(cv.getUnitNumber(), unit)
                        || !Objects.equals(cv.getWord(), word)
                        || !Objects.equals(cv.getPartOfSpeech(), pos)
                        || !Objects.equals(cv.getIpa(), ipa)
                        || !Objects.equals(cv.getMeaningVi(), meaningVi)) {
                    // In-place update preserves common_vocab.id so user_common_vocab_progress is never cascade-deleted
                    cv.setUnitNumber(unit);
                    cv.setWord(word);
                    cv.setPartOfSpeech(pos);
                    cv.setIpa(ipa);
                    cv.setMeaningVi(meaningVi);
                    toSave.add(cv);
                    updated++;
                }
            }

            if (!toSave.isEmpty()) {
                commonVocabRepository.saveAll(toSave);
                log.info("Synced common TOEIC vocabulary in-place ({} inserted, {} updated).", inserted, updated);
            }
        } catch (Exception e) {
            log.error("Failed to seed 1000 common TOEIC vocabulary words", e);
        }
    }

    private void seedGrammarLessons() {
        // Skip parsing the 2.26MB JSON file on normal restarts once seeded
        if (grammarLessonRepository.count() > 0) {
            return;
        }
        Path jsonFile = seedsDir.resolve("toeic-grammar-lessons.json");
        if (!Files.exists(jsonFile)) {
            log.warn("Grammar lessons file not found at {}", jsonFile);
            return;
        }
        try {
            JsonNode arr = objectMapper.readTree(Files.readString(jsonFile));
            if (!arr.isArray() || arr.isEmpty()) return;
            List<GrammarLesson> batch = new ArrayList<>(arr.size());
            for (JsonNode n : arr) {
                String slug = n.path("slug").asText();
                GrammarLesson lesson = grammarLessonRepository.findBySlug(slug).orElseGet(GrammarLesson::new);
                lesson.setSlug(slug);
                lesson.setCategorySlug(n.path("categorySlug").asText("basic"));
                lesson.setCategoryTitle(n.path("categoryTitle").asText("Ngữ pháp cơ bản"));
                lesson.setCategoryOrder(n.path("categoryOrder").asInt(1));
                lesson.setLessonOrder(n.path("lessonOrder").asInt(1));
                lesson.setGlobalOrder(n.path("globalOrder").asInt(1));
                lesson.setTitleVi(n.path("titleVi").asText(slug));
                lesson.setTitleEn(n.path("titleEn").asText(""));
                lesson.setCefrLevel(n.path("cefrLevel").asText("B1"));
                lesson.setSummary(n.path("summary").asText(""));
                List<Map<String, String>> sections = objectMapper.convertValue(
                        n.path("sections"),
                        new TypeReference<List<Map<String, String>>>() {}
                );
                List<Map<String, Object>> quizzes = objectMapper.convertValue(
                        n.path("quizzes"),
                        new TypeReference<List<Map<String, Object>>>() {}
                );
                lesson.setSections(sections != null ? sections : List.of());
                lesson.setContentHtml(n.path("contentHtml").asText(""));
                lesson.setQuizzes(quizzes != null ? quizzes : List.of());
                lesson.setQuizCount(lesson.getQuizzes().size());
                batch.add(lesson);
            }
            grammarLessonRepository.saveAll(batch);
            log.info("Seeded {} TOEIC grammar lessons into PostgreSQL.", batch.size());
        } catch (Exception e) {
            log.error("Failed to seed TOEIC grammar lessons", e);
        }
    }

    private void seedTopicVocab() {
        // Skip parsing the 1.59MB JSON file on normal restarts when already seeded & CEFR-backfilled
        long existingCount = topicVocabRepository.count();
        if (existingCount > 0 && !topicVocabRepository.existsByCefrLevelIsNullOrCefrLevel("")) {
            return;
        }
        Path jsonFile = seedsDir.resolve("toeic-topic-vocab.json");
        if (!Files.exists(jsonFile)) {
            log.warn("Topic vocab file not found at {}", jsonFile);
            return;
        }
        try {
            JsonNode arr = objectMapper.readTree(Files.readString(jsonFile));
            if (!arr.isArray() || arr.isEmpty()) return;
            List<TopicVocab> batch = new ArrayList<>(arr.size());
            for (JsonNode n : arr) {
                String sourceId = n.path("sourceId").asText();
                TopicVocab tv = topicVocabRepository.findBySourceId(sourceId).orElseGet(TopicVocab::new);
                tv.setSourceId(sourceId);
                tv.setSortOrder(n.path("sortOrder").asInt(0));
                tv.setWord(n.path("word").asText(""));
                tv.setIpa(n.path("ipa").asText(""));
                tv.setPartOfSpeech(n.path("partOfSpeech").asText(""));
                tv.setMeaningVi(n.path("meaningVi").asText(""));
                tv.setTopicId(n.path("topicId").asText("common"));
                tv.setTopicOrder(n.path("topicOrder").asInt(25));
                tv.setTopicTitleVi(n.path("topicTitleVi").asText("Từ thông dụng trong đề"));
                tv.setTopicTitleEn(n.path("topicTitleEn").asText("Common Test Words"));
                tv.setTargetBand(n.path("targetBand").asText("650+"));
                tv.setCefrLevel(n.path("cefrLevel").asText(""));
                List<String> examples = objectMapper.convertValue(
                        n.path("examples"),
                        new TypeReference<List<String>>() {}
                );
                tv.setExamples(examples != null ? examples : List.of());
                tv.setMnemonicTip(n.path("mnemonicTip").asText(""));
                tv.setParaphrasePair(n.path("paraphrasePair").asText(""));
                batch.add(tv);
            }
            topicVocabRepository.saveAll(batch);
            log.info("Seeded {} topic vocabulary entries into PostgreSQL.", batch.size());
        } catch (Exception e) {
            log.error("Failed to seed topic vocabulary", e);
        }
    }

    private void seedToeicGrammarRoadmap() {
        Path jsonFile = seedsDir.resolve("toeic-grammar-roadmap.json");
        if (!Files.exists(jsonFile)) {
            log.warn("TOEIC grammar roadmap file not found at {}", jsonFile);
            return;
        }
        try {
            JsonNode root = objectMapper.readTree(Files.readString(jsonFile));
            JsonNode lessonsArr = root.path("lessons");
            if (lessonsArr.isArray() && !lessonsArr.isEmpty() && toeicGrammarLessonRepository.count() < lessonsArr.size()) {
                List<ToeicGrammarLesson> batch = new ArrayList<>(lessonsArr.size());
                for (JsonNode n : lessonsArr) {
                    String slug = n.path("slug").asText();
                    ToeicGrammarLesson l = toeicGrammarLessonRepository.findBySlug(slug).orElseGet(ToeicGrammarLesson::new);
                    l.setSlug(slug);
                    l.setStageKey(n.path("stageKey").asText("foundation"));
                    l.setStageOrder(n.path("stageOrder").asInt(1));
                    l.setStageTitle(n.path("stageTitle").asText(""));
                    l.setTargetBand(n.path("targetBand").asText("450+"));
                    l.setLessonOrder(n.path("lessonOrder").asInt(1));
                    l.setGlobalOrder(n.path("globalOrder").asInt(1));
                    l.setTitle(n.path("title").asText(slug));
                    l.setTagline(n.path("tagline").asText(""));
                    l.setMinutes(n.path("minutes").asInt(10));
                    l.setPerTestP5(n.path("perTestP5").asDouble(0.0));
                    l.setPerTestP6(n.path("perTestP6").asDouble(0.0));
                    l.setRuleFormula(n.path("ruleFormula").asText(""));
                    l.setRulesCount(n.path("rulesCount").asInt(0));
                    l.setPracticeCount(n.path("practiceCount").asInt(0));
                    Map<String, Object> sheet = objectMapper.convertValue(n.path("sheet"), new TypeReference<Map<String, Object>>() {});
                    Map<String, Object> pedagogy = objectMapper.convertValue(n.path("pedagogy"), new TypeReference<Map<String, Object>>() {});
                    List<Map<String, Object>> practice = objectMapper.convertValue(n.path("practice"), new TypeReference<List<Map<String, Object>>>() {});
                    List<Map<String, Object>> tips = objectMapper.convertValue(n.path("tips"), new TypeReference<List<Map<String, Object>>>() {});
                    l.setSheet(sheet != null ? sheet : Map.of());
                    l.setPedagogy(pedagogy != null ? pedagogy : Map.of());
                    l.setPractice(practice != null ? practice : List.of());
                    l.setTips(tips != null ? tips : List.of());
                    batch.add(l);
                }
                toeicGrammarLessonRepository.saveAll(batch);
                log.info("Seeded {} TOEIC grammar roadmap lessons into PostgreSQL.", batch.size());
            }

            JsonNode cpArr = root.path("checkpoints");
            if (cpArr.isArray() && !cpArr.isEmpty()) {
                List<ToeicGrammarCheckpoint> cpBatch = new ArrayList<>();
                for (JsonNode n : cpArr) {
                    String stageKey = n.path("stageKey").asText();
                    int stageOrder = n.path("stageOrder").asInt(1);
                    String targetBand = n.path("targetBand").asText("450+");
                    String title = n.path("title").asText(stageKey);
                    int passScore = n.path("passScore").asInt(7);
                    int totalQuestions = n.path("totalQuestions").asInt(10);
                    List<Map<String, Object>> qs = objectMapper.convertValue(
                            n.path("questions"),
                            new TypeReference<List<Map<String, Object>>>() {}
                    );
                    List<Map<String, Object>> safeQs = qs != null ? qs : List.of();

                    ToeicGrammarCheckpoint cp = toeicGrammarCheckpointRepository.findByStageKey(stageKey).orElse(null);
                    boolean changed = cp == null
                            || !Objects.equals(cp.getStageOrder(), stageOrder)
                            || !Objects.equals(cp.getTargetBand(), targetBand)
                            || !Objects.equals(cp.getTitle(), title)
                            || !Objects.equals(cp.getPassScore(), passScore)
                            || !Objects.equals(cp.getTotalQuestions(), totalQuestions)
                            || !Objects.equals(cp.getQuestions(), safeQs);
                    if (changed) {
                        if (cp == null) {
                            cp = new ToeicGrammarCheckpoint();
                            cp.setStageKey(stageKey);
                        }
                        cp.setStageOrder(stageOrder);
                        cp.setTargetBand(targetBand);
                        cp.setTitle(title);
                        cp.setPassScore(passScore);
                        cp.setTotalQuestions(totalQuestions);
                        cp.setQuestions(safeQs);
                        cpBatch.add(cp);
                    }
                }
                if (!cpBatch.isEmpty()) {
                    toeicGrammarCheckpointRepository.saveAll(cpBatch);
                    log.info("Synced {} updated TOEIC grammar checkpoints into PostgreSQL.", cpBatch.size());
                }
            }
        } catch (Exception e) {
            log.error("Failed to seed TOEIC grammar roadmap", e);
        }
    }
}
