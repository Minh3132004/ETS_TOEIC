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
        Path jsonFile = seedsDir.resolve("toeic-grammar-lessons.json");
        if (!Files.exists(jsonFile)) {
            log.warn("Grammar lessons file not found at {}", jsonFile);
            return;
        }
        try {
            JsonNode arr = objectMapper.readTree(Files.readString(jsonFile));
            if (!arr.isArray() || arr.isEmpty()) return;
            Map<String, GrammarLesson> existingBySlug = new HashMap<>();
            for (GrammarLesson gl : grammarLessonRepository.findAll()) {
                existingBySlug.put(gl.getSlug(), gl);
            }
            List<GrammarLesson> batch = new ArrayList<>();
            int inserted = 0;
            int updated = 0;
            for (JsonNode n : arr) {
                String slug = n.path("slug").asText();
                GrammarLesson existing = existingBySlug.get(slug);
                String categorySlug = n.path("categorySlug").asText("basic");
                String categoryTitle = n.path("categoryTitle").asText("Ngữ pháp cơ bản");
                int categoryOrder = n.path("categoryOrder").asInt(1);
                int lessonOrder = n.path("lessonOrder").asInt(1);
                int globalOrder = n.path("globalOrder").asInt(1);
                String titleVi = n.path("titleVi").asText(slug);
                String titleEn = n.path("titleEn").asText("");
                String cefrLevel = n.path("cefrLevel").asText("B1");
                String summary = n.path("summary").asText("");
                List<Map<String, String>> sections = objectMapper.convertValue(
                        n.path("sections"),
                        new TypeReference<List<Map<String, String>>>() {}
                );
                List<Map<String, Object>> quizzes = objectMapper.convertValue(
                        n.path("quizzes"),
                        new TypeReference<List<Map<String, Object>>>() {}
                );
                List<Map<String, String>> safeSections = sections != null ? sections : List.of();
                List<Map<String, Object>> safeQuizzes = quizzes != null ? quizzes : List.of();
                String contentHtml = n.path("contentHtml").asText("");

                boolean changed = existing == null
                        || !Objects.equals(existing.getCategorySlug(), categorySlug)
                        || !Objects.equals(existing.getCategoryTitle(), categoryTitle)
                        || existing.getCategoryOrder() != categoryOrder
                        || existing.getLessonOrder() != lessonOrder
                        || existing.getGlobalOrder() != globalOrder
                        || !Objects.equals(existing.getTitleVi(), titleVi)
                        || !Objects.equals(existing.getTitleEn(), titleEn)
                        || !Objects.equals(existing.getCefrLevel(), cefrLevel)
                        || !Objects.equals(existing.getSummary(), summary)
                        || !Objects.equals(existing.getSections(), safeSections)
                        || !Objects.equals(existing.getContentHtml(), contentHtml)
                        || !Objects.equals(existing.getQuizzes(), safeQuizzes)
                        || existing.getQuizCount() != safeQuizzes.size();
                if (!changed) continue;

                GrammarLesson lesson = existing != null ? existing : new GrammarLesson();
                if (existing == null) inserted++;
                else updated++;
                lesson.setSlug(slug);
                lesson.setCategorySlug(categorySlug);
                lesson.setCategoryTitle(categoryTitle);
                lesson.setCategoryOrder(categoryOrder);
                lesson.setLessonOrder(lessonOrder);
                lesson.setGlobalOrder(globalOrder);
                lesson.setTitleVi(titleVi);
                lesson.setTitleEn(titleEn);
                lesson.setCefrLevel(cefrLevel);
                lesson.setSummary(summary);
                lesson.setSections(safeSections);
                lesson.setContentHtml(contentHtml);
                lesson.setQuizzes(safeQuizzes);
                lesson.setQuizCount(safeQuizzes.size());
                batch.add(lesson);
            }
            if (!batch.isEmpty()) {
                grammarLessonRepository.saveAll(batch);
                log.info("Synced TOEIC grammar reference lessons in-place ({} inserted, {} updated).", inserted, updated);
            }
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
            if (lessonsArr.isArray() && !lessonsArr.isEmpty()) {
                Map<String, ToeicGrammarLesson> existingBySlug = new HashMap<>();
                for (ToeicGrammarLesson existing : toeicGrammarLessonRepository.findAll()) {
                    existingBySlug.put(existing.getSlug(), existing);
                }
                List<ToeicGrammarLesson> batch = new ArrayList<>();
                int inserted = 0;
                int updated = 0;
                for (JsonNode n : lessonsArr) {
                    String slug = n.path("slug").asText();
                    String stageKey = n.path("stageKey").asText("foundation");
                    int stageOrder = n.path("stageOrder").asInt(1);
                    String stageTitle = n.path("stageTitle").asText("");
                    String targetBand = n.path("targetBand").asText("450+");
                    int lessonOrder = n.path("lessonOrder").asInt(1);
                    int globalOrder = n.path("globalOrder").asInt(1);
                    String title = n.path("title").asText(slug);
                    String tagline = n.path("tagline").asText("");
                    int minutes = n.path("minutes").asInt(10);
                    double perTestP5 = n.path("perTestP5").asDouble(0.0);
                    double perTestP6 = n.path("perTestP6").asDouble(0.0);
                    String ruleFormula = n.path("ruleFormula").asText("");
                    int rulesCount = n.path("rulesCount").asInt(0);
                    int practiceCount = n.path("practiceCount").asInt(0);
                    Map<String, Object> sheet = objectMapper.convertValue(n.path("sheet"), new TypeReference<Map<String, Object>>() {});
                    Map<String, Object> pedagogy = objectMapper.convertValue(n.path("pedagogy"), new TypeReference<Map<String, Object>>() {});
                    List<Map<String, Object>> practice = objectMapper.convertValue(n.path("practice"), new TypeReference<List<Map<String, Object>>>() {});
                    List<Map<String, Object>> tips = objectMapper.convertValue(n.path("tips"), new TypeReference<List<Map<String, Object>>>() {});
                    Map<String, Object> safeSheet = sheet != null ? sheet : Map.of();
                    Map<String, Object> safePed = pedagogy != null ? pedagogy : Map.of();
                    List<Map<String, Object>> safePractice = practice != null ? practice : List.of();
                    List<Map<String, Object>> safeTips = tips != null ? tips : List.of();

                    ToeicGrammarLesson l = existingBySlug.get(slug);
                    boolean changed = l == null
                            || !Objects.equals(l.getStageKey(), stageKey)
                            || !Objects.equals(l.getStageOrder(), stageOrder)
                            || !Objects.equals(l.getStageTitle(), stageTitle)
                            || !Objects.equals(l.getTargetBand(), targetBand)
                            || !Objects.equals(l.getLessonOrder(), lessonOrder)
                            || !Objects.equals(l.getGlobalOrder(), globalOrder)
                            || !Objects.equals(l.getTitle(), title)
                            || !Objects.equals(l.getTagline(), tagline)
                            || !Objects.equals(l.getMinutes(), minutes)
                            || !Objects.equals(l.getRuleFormula(), ruleFormula)
                            || !Objects.equals(l.getRulesCount(), rulesCount)
                            || !Objects.equals(l.getPracticeCount(), practiceCount)
                            || !Objects.equals(l.getPractice(), safePractice)
                            || !Objects.equals(l.getSheet(), safeSheet)
                            || !Objects.equals(l.getPedagogy(), safePed)
                            || !Objects.equals(l.getTips(), safeTips);
                    if (!changed) continue;

                    if (l == null) {
                        l = new ToeicGrammarLesson();
                        l.setSlug(slug);
                        inserted++;
                    } else {
                        updated++;
                    }
                    l.setStageKey(stageKey);
                    l.setStageOrder(stageOrder);
                    l.setStageTitle(stageTitle);
                    l.setTargetBand(targetBand);
                    l.setLessonOrder(lessonOrder);
                    l.setGlobalOrder(globalOrder);
                    l.setTitle(title);
                    l.setTagline(tagline);
                    l.setMinutes(minutes);
                    l.setPerTestP5(perTestP5);
                    l.setPerTestP6(perTestP6);
                    l.setRuleFormula(ruleFormula);
                    l.setRulesCount(rulesCount);
                    l.setPracticeCount(practiceCount);
                    l.setSheet(safeSheet);
                    l.setPedagogy(safePed);
                    l.setPractice(safePractice);
                    l.setTips(safeTips);
                    batch.add(l);
                }
                if (!batch.isEmpty()) {
                    toeicGrammarLessonRepository.saveAll(batch);
                    log.info("Synced TOEIC grammar roadmap lessons in-place ({} inserted, {} updated).", inserted, updated);
                }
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
