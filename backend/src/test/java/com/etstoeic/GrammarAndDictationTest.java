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
        DictationService service = new DictationService(null, null, null, null, null, null);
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
}
