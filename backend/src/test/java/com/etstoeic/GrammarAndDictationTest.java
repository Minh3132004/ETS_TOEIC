package com.etstoeic;

import com.etstoeic.service.DictationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class GrammarAndDictationTest {

    @Test
    @SuppressWarnings("unchecked")
    void dictationVocabFilterDoesNotLeakNextSentences() throws Exception {
        DictationService service = new DictationService(null, null, null, null, null, null, null);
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
        Path path = Path.of("../shared/config/toeic-grammar-lessons.json").toAbsolutePath().normalize();
        assertTrue(Files.exists(path), "Grammar JSON must exist at " + path);
        ObjectMapper om = new ObjectMapper();
        JsonNode arr = om.readTree(Files.readString(path));
        assertTrue(arr.isArray());
        assertEquals(131, arr.size());

        int totalQuizzes = 0;
        for (JsonNode n : arr) {
            assertFalse(n.path("slug").asText().isBlank());
            assertFalse(n.path("titleVi").asText().isBlank());
            assertFalse(n.path("contentHtml").asText().isBlank());
            assertTrue(n.path("quizzes").isArray() && !n.path("quizzes").isEmpty());
            totalQuizzes += n.path("quizzes").size();
        }
        assertEquals(655, totalQuizzes);
    }

    @Test
    void topicVocabAndRoadmapGrammarJsonLoadCleanly() throws Exception {
        ObjectMapper om = new ObjectMapper();

        Path vocabPath = Path.of("../shared/config/toeic-topic-vocab.json").toAbsolutePath().normalize();
        assertTrue(Files.exists(vocabPath), "Topic vocab JSON must exist at " + vocabPath);
        JsonNode vocabArr = om.readTree(Files.readString(vocabPath));
        assertTrue(vocabArr.isArray());
        assertEquals(2245, vocabArr.size());
        for (JsonNode v : vocabArr) {
            assertFalse(v.path("cefrLevel").asText("").isBlank(), "Every topic vocab entry must have CEFR level");
        }

        Path roadmapPath = Path.of("../shared/config/toeic-grammar-roadmap.json").toAbsolutePath().normalize();
        assertTrue(Files.exists(roadmapPath), "Grammar roadmap JSON must exist at " + roadmapPath);
        JsonNode root = om.readTree(Files.readString(roadmapPath));
        assertEquals(15, root.path("lessons").size());
        assertEquals(3, root.path("checkpoints").size());
        int totalCpQs = 0;
        for (JsonNode cp : root.path("checkpoints")) {
            totalCpQs += cp.path("questions").size();
        }
        assertEquals(30, totalCpQs);
    }
}
