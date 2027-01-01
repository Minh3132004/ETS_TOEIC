package com.etstoeic.unit;

import com.etstoeic.dto.ToeicGrammarDtos.SaveRoadmapProgressRequest;
import com.etstoeic.entity.UserToeicGrammarProgress;
import com.etstoeic.repository.UserToeicGrammarProgressRepository;
import com.etstoeic.service.ActivityService;
import com.etstoeic.service.DictationService;
import com.etstoeic.service.ToeicGrammarService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class GrammarAndDictationTest {

    @Test
    @SuppressWarnings("unchecked")
    void dictationVocabFilterDoesNotLeakNextSentences() throws Exception {
        DictationService service = new DictationService(null, null, null, null, null);
        Method filter = DictationService.class.getDeclaredMethod("filterVocabForSegment", String.class, List.class);
        filter.setAccessible(true);

        List<Map<String, String>> q1Vocab = List.of(
                Map.of("word", "sweep", "ipa", "/swiːp/", "pos", "v", "meaningVi", "quét (dọn)"),
                Map.of("word", "clipboard", "ipa", "/ˈklɪpbɔːrd/", "pos", "n", "meaningVi", "bảng kẹp giấy"),
                Map.of("word", "put on", "ipa", "/pʊt ɑːn/", "pos", "cụm", "meaningVi", "mặc vào, đội vào (quần")
        );

        List<Map<String, String>> segA = (List<Map<String, String>>) filter.invoke(
                service, "One of the men is sweeping the floor.", q1Vocab);
        assertEquals(1, segA.size());
        assertEquals("sweep", segA.get(0).get("word"));

        List<Map<String, String>> segB = (List<Map<String, String>>) filter.invoke(
                service, "One of the men is holding a clipboard.", q1Vocab);
        assertEquals(1, segB.size());
        assertEquals("clipboard", segB.get(0).get("word"));

        List<Map<String, String>> segC = (List<Map<String, String>>) filter.invoke(
                service, "One of the men is putting on a hard hat.", q1Vocab);
        assertEquals(1, segC.size());
        assertEquals("put on", segC.get(0).get("word"));
        assertEquals("mặc vào, đội vào", segC.get(0).get("meaningVi"));

        List<Map<String, String>> segD = (List<Map<String, String>>) filter.invoke(
                service, "One of the men is talking on the phone.", q1Vocab);
        assertTrue(segD.isEmpty());
    }

    @Test
    void grammarLessonsJsonLoadsCleanly() throws Exception {
        Path path = Path.of("seeds/toeic-grammar-lessons.json").toAbsolutePath().normalize();
        assertTrue(Files.exists(path), "Grammar JSON must exist at " + path);
        ObjectMapper om = new ObjectMapper();
        JsonNode arr = om.readTree(Files.readString(path));
        assertTrue(arr.isArray());
        assertEquals(149, arr.size());

        int totalQuizzes = 0;
        for (JsonNode n : arr) {
            String slug = n.path("slug").asText();
            String html = n.path("contentHtml").asText();
            assertFalse(slug.isBlank());
            assertFalse(n.path("titleVi").asText().isBlank());
            assertFalse(n.path("titleEn").asText().isBlank(), "titleEn missing on " + slug);
            assertFalse(html.isBlank());
            assertFalse(html.contains("~~"), "Raw markdown ~~ in " + slug);
            if (html.contains("<table")) {
                assertTrue(html.contains("tbl-wrap"), "Table must be wrapped in tbl-wrap on " + slug);
            }
            assertTrue(html.contains("ex-en"), "Clickable TTS .ex-en examples missing on " + slug);
            JsonNode quizzes = n.path("quizzes");
            assertTrue(quizzes.isArray() && !quizzes.isEmpty());
            for (JsonNode q : quizzes) {
                JsonNode opts = q.path("options");
                assertTrue(opts.isArray() && opts.size() >= 3, "Quiz options too short on " + slug);
                int cIdx = q.path("correctIndex").asInt(-1);
                assertTrue(cIdx >= 0 && cIdx < opts.size(), "Invalid correctIndex on " + slug);
                Set<String> seenOpts = new HashSet<>();
                for (JsonNode opt : opts) {
                    String norm = opt.asText("").trim().toLowerCase();
                    assertFalse(norm.isBlank(), "Blank quiz option on " + slug);
                    assertTrue(seenOpts.add(norm),
                            "Duplicate quiz option '" + opt.asText() + "' on " + slug + " Q" + q.path("index").asInt());
                }
            }
            totalQuizzes += quizzes.size();
        }
        assertEquals(763, totalQuizzes);
    }

    @Test
    void topicVocabAndRoadmapGrammarJsonLoadCleanly() throws Exception {
        ObjectMapper om = new ObjectMapper();

        Path refPath = Path.of("seeds/toeic-grammar-lessons.json").toAbsolutePath().normalize();
        Set<String> validRefSlugs = new HashSet<>();
        for (JsonNode r : om.readTree(Files.readString(refPath))) {
            validRefSlugs.add(r.path("slug").asText());
        }

        Path vocabPath = Path.of("seeds/toeic-topic-vocab.json").toAbsolutePath().normalize();
        assertTrue(Files.exists(vocabPath), "Topic vocab JSON must exist at " + vocabPath);
        JsonNode vocabArr = om.readTree(Files.readString(vocabPath));
        assertTrue(vocabArr.isArray());
        assertEquals(2245, vocabArr.size());
        for (JsonNode v : vocabArr) {
            assertFalse(v.path("cefrLevel").asText("").isBlank(), "Every topic vocab entry must have CEFR level");
        }

        Path roadmapPath = Path.of("seeds/toeic-grammar-roadmap.json").toAbsolutePath().normalize();
        assertTrue(Files.exists(roadmapPath), "Grammar roadmap JSON must exist at " + roadmapPath);
        String rawRoadmap = Files.readString(roadmapPath);
        assertFalse(rawRoadmap.contains("$3f"), "Corrupted $3f placeholder must not exist");
        JsonNode root = om.readTree(rawRoadmap);
        assertEquals(25, root.path("lessons").size());
        int totalPracticeQs = 0;
        for (JsonNode lesson : root.path("lessons")) {
            String slug = lesson.path("slug").asText();
            assertEquals(10, lesson.path("practice").size(), "Each roadmap lesson should have 10 Part 5 practice Qs: " + slug);
            assertEquals(10, lesson.path("practiceCount").asInt());
            for (JsonNode pq : lesson.path("practice")) {
                assertDistinctOptionsObject(pq.path("options"), pq.path("correctAnswer").asText(""), pq.path("id").asText());
            }
            JsonNode p6 = lesson.path("pedagogy").path("part6Mini");
            assertFalse(p6.path("passageVi").asText("").isBlank(), "Missing Part 6 passageVi on " + slug);
            for (JsonNode bl : p6.path("blanks")) {
                assertDistinctOptionsObject(bl.path("options"), bl.path("correctAnswer").asText(""), slug + "/" + bl.path("id").asText());
            }
            for (JsonNode link : lesson.path("pedagogy").path("relatedGrammarLinks")) {
                String refSlug = link.path("slug").asText();
                assertTrue(validRefSlugs.contains(refSlug), "Broken cross-link " + refSlug + " on " + slug);
            }
            totalPracticeQs += lesson.path("practice").size();
        }
        assertEquals(250, totalPracticeQs);

        assertEquals(4, root.path("checkpoints").size());
        int totalCpQs = 0;
        boolean foundMastery = false;
        for (JsonNode cp : root.path("checkpoints")) {
            for (JsonNode q : cp.path("questions")) {
                assertTrue(q.path("explanation").asText("").contains("<p><b>Dịch nghĩa:</b>"),
                        "Checkpoint explanation must use structured <p><b> HTML: " + q.path("id").asText());
                assertDistinctOptionsObject(q.path("options"), q.path("correctAnswer").asText(""), q.path("id").asText());
            }
            totalCpQs += cp.path("questions").size();
            if ("mastery".equals(cp.path("stageKey").asText())) {
                foundMastery = true;
                assertEquals(50, cp.path("questions").size());
                assertEquals(38, cp.path("passScore").asInt());
            }
        }
        assertTrue(foundMastery, "Stage 4 mastery graduation checkpoint must exist");
        assertEquals(80, totalCpQs);
    }

    @Test
    void checkpointRetakeNeverDowngradesPassedStatus() {
        UserToeicGrammarProgress existing = new UserToeicGrammarProgress();
        existing.setUserId(42L);
        existing.setItemType("CHECKPOINT");
        existing.setItemKey("foundation");
        existing.setCompleted(true);
        existing.setBestScore(9);
        existing.setTotalQuestions(10);

        AtomicReference<UserToeicGrammarProgress> saved = new AtomicReference<>(existing);
        UserToeicGrammarProgressRepository repo = (UserToeicGrammarProgressRepository) Proxy.newProxyInstance(
                UserToeicGrammarProgressRepository.class.getClassLoader(),
                new Class<?>[]{UserToeicGrammarProgressRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByUserIdAndItemTypeAndItemKey" -> Optional.of(saved.get());
                    case "save" -> {
                        saved.set((UserToeicGrammarProgress) args[0]);
                        yield saved.get();
                    }
                    default -> null;
                }
        );

        ActivityService noopActivity = new ActivityService(null, null, null) {
            @Override
            public void recordStudyAction(Long userId, int count) {
                // no-op in unit test
            }
        };

        ToeicGrammarService service = new ToeicGrammarService(repo, noopActivity, null);
        var result = service.saveProgress(
                new SaveRoadmapProgressRequest("CHECKPOINT", "foundation", false, 5, 10),
                42L,
                null
        );

        assertTrue(result.completed(), "Retaking a passed checkpoint with a lower score must preserve completed=true");
        assertEquals(9, result.bestScore(), "bestScore must remain Math.max(9, 5)");
    }

    private static void assertDistinctOptionsObject(JsonNode opts, String correctAnswer, String label) {
        assertTrue(opts.isObject() && opts.size() == 4, "Expected 4 options on " + label);
        assertTrue(opts.has(correctAnswer), "Invalid correctAnswer '" + correctAnswer + "' on " + label);
        Set<String> seen = new HashSet<>();
        opts.fields().forEachRemaining(e -> {
            String norm = e.getValue().asText("").trim().toLowerCase();
            assertFalse(norm.isBlank(), "Blank option on " + label);
            assertTrue(seen.add(norm), "Duplicate option '" + e.getValue().asText() + "' on " + label);
        });
    }
}
