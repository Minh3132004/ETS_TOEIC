package com.etstoeic.service;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.DictationDtos.*;
import com.etstoeic.entity.*;
import com.etstoeic.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class DictationService {
    private static final Pattern NON_WORD = Pattern.compile("[^a-z0-9'-]+");
    private static final Map<String, Set<String>> IRREGULAR_FORMS = Map.ofEntries(
            Map.entry("be", Set.of("am", "is", "are", "was", "were", "been", "being")),
            Map.entry("have", Set.of("has", "had", "having")),
            Map.entry("do", Set.of("does", "did", "done", "doing")),
            Map.entry("go", Set.of("goes", "went", "gone", "going")),
            Map.entry("put", Set.of("puts", "putting")),
            Map.entry("set", Set.of("sets", "setting")),
            Map.entry("cut", Set.of("cuts", "cutting")),
            Map.entry("let", Set.of("lets", "letting")),
            Map.entry("shut", Set.of("shuts", "shutting")),
            Map.entry("get", Set.of("gets", "got", "gotten", "getting")),
            Map.entry("sit", Set.of("sits", "sat", "sitting")),
            Map.entry("run", Set.of("runs", "ran", "running")),
            Map.entry("swim", Set.of("swims", "swam", "swum", "swimming")),
            Map.entry("take", Set.of("takes", "took", "taken", "taking")),
            Map.entry("make", Set.of("makes", "made", "making")),
            Map.entry("hold", Set.of("holds", "held", "holding")),
            Map.entry("wear", Set.of("wears", "wore", "worn", "wearing")),
            Map.entry("stand", Set.of("stands", "stood", "standing")),
            Map.entry("hang", Set.of("hangs", "hung", "hanged", "hanging")),
            Map.entry("sweep", Set.of("sweeps", "swept", "sweeping")),
            Map.entry("write", Set.of("writes", "wrote", "written", "writing")),
            Map.entry("give", Set.of("gives", "gave", "given", "giving")),
            Map.entry("buy", Set.of("buys", "bought", "buying")),
            Map.entry("bring", Set.of("brings", "brought", "bringing")),
            Map.entry("build", Set.of("builds", "built", "building")),
            Map.entry("catch", Set.of("catches", "caught", "catching")),
            Map.entry("choose", Set.of("chooses", "chose", "chosen", "choosing")),
            Map.entry("come", Set.of("comes", "came", "coming")),
            Map.entry("draw", Set.of("draws", "drew", "drawn", "drawing")),
            Map.entry("drink", Set.of("drinks", "drank", "drunk", "drinking")),
            Map.entry("drive", Set.of("drives", "drove", "driven", "driving")),
            Map.entry("eat", Set.of("eats", "ate", "eaten", "eating")),
            Map.entry("fall", Set.of("falls", "fell", "fallen", "falling")),
            Map.entry("feel", Set.of("feels", "felt", "feeling")),
            Map.entry("find", Set.of("finds", "found", "finding")),
            Map.entry("fly", Set.of("flies", "flew", "flown", "flying")),
            Map.entry("forget", Set.of("forgets", "forgot", "forgotten", "forgetting")),
            Map.entry("grow", Set.of("grows", "grew", "grown", "growing")),
            Map.entry("hear", Set.of("hears", "heard", "hearing")),
            Map.entry("keep", Set.of("keeps", "kept", "keeping")),
            Map.entry("know", Set.of("knows", "knew", "known", "knowing")),
            Map.entry("lay", Set.of("lays", "laid", "laying")),
            Map.entry("lead", Set.of("leads", "led", "leading")),
            Map.entry("leave", Set.of("leaves", "left", "leaving")),
            Map.entry("lend", Set.of("lends", "lent", "lending")),
            Map.entry("lie", Set.of("lies", "lay", "lain", "lying")),
            Map.entry("lose", Set.of("loses", "lost", "losing")),
            Map.entry("meet", Set.of("meets", "met", "meeting")),
            Map.entry("pay", Set.of("pays", "paid", "paying")),
            Map.entry("ride", Set.of("rides", "rode", "ridden", "riding")),
            Map.entry("ring", Set.of("rings", "rang", "rung", "ringing")),
            Map.entry("rise", Set.of("rises", "rose", "risen", "rising")),
            Map.entry("say", Set.of("says", "said", "saying")),
            Map.entry("see", Set.of("sees", "saw", "seen", "seeing")),
            Map.entry("sell", Set.of("sells", "sold", "selling")),
            Map.entry("send", Set.of("sends", "sent", "sending")),
            Map.entry("shake", Set.of("shakes", "shook", "shaken", "shaking")),
            Map.entry("shine", Set.of("shines", "shone", "shining")),
            Map.entry("show", Set.of("shows", "showed", "shown", "showing")),
            Map.entry("sing", Set.of("sings", "sang", "sung", "singing")),
            Map.entry("speak", Set.of("speaks", "spoke", "spoken", "speaking")),
            Map.entry("spend", Set.of("spends", "spent", "spending")),
            Map.entry("teach", Set.of("teaches", "taught", "teaching")),
            Map.entry("tear", Set.of("tears", "tore", "torn", "tearing")),
            Map.entry("tell", Set.of("tells", "told", "telling")),
            Map.entry("think", Set.of("thinks", "thought", "thinking")),
            Map.entry("throw", Set.of("throws", "threw", "thrown", "throwing")),
            Map.entry("understand", Set.of("understands", "understood", "understanding")),
            Map.entry("wake", Set.of("wakes", "woke", "woken", "waking")),
            Map.entry("win", Set.of("wins", "won", "winning")),
            Map.entry("man", Set.of("men")),
            Map.entry("woman", Set.of("women")),
            Map.entry("child", Set.of("children")),
            Map.entry("person", Set.of("people")),
            Map.entry("shelf", Set.of("shelves")),
            Map.entry("leaf", Set.of("leaves")),
            Map.entry("knife", Set.of("knives")),
            Map.entry("foot", Set.of("feet"))
    );
    private final ExamTestRepository testRepository;
    private final DictationSegmentRepository segmentRepository;
    private final UserDictationProgressRepository progressRepository;
    private final QuestionRepository questionRepository;
    private final QuestionGroupRepository groupRepository;
    private final MediaStorageService mediaStorageService;
    private final ActivityService activityService;

    public DictationService(
            ExamTestRepository testRepository,
            DictationSegmentRepository segmentRepository,
            UserDictationProgressRepository progressRepository,
            QuestionRepository questionRepository,
            QuestionGroupRepository groupRepository,
            MediaStorageService mediaStorageService,
            ActivityService activityService
    ) {
        this.testRepository = testRepository;
        this.segmentRepository = segmentRepository;
        this.progressRepository = progressRepository;
        this.questionRepository = questionRepository;
        this.groupRepository = groupRepository;
        this.mediaStorageService = mediaStorageService;
        this.activityService = activityService;
    }

    @Transactional(readOnly = true)
    public List<DictationTestSummaryDto> listDictationTests(Integer year, Long userId, String guestToken) {
        List<ExamTest> tests = (year != null)
                ? testRepository.findAllByYearAndPublishedTrueOrderByTestNumberAsc(year)
                : testRepository.findAllByPublishedTrueOrderByYearDescTestNumberAsc();

        List<ExamTest> dictationTests = tests.stream()
                .filter(t -> t.isHasDictation() && t.getDictationSegmentCount() != null && t.getDictationSegmentCount() > 0)
                .toList();

        // Build per-test completion counts efficiently if user/guest has completed segments
        Map<Long, Integer> fillDoneByTest = new HashMap<>();
        Map<Long, Integer> fullDoneByTest = new HashMap<>();

        List<UserDictationProgress> completedList = List.of();
        if (userId != null) {
            completedList = progressRepository.findByUserIdAndCompletedTrue(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            completedList = progressRepository.findByGuestTokenAndUserIdIsNullAndCompletedTrue(guestToken.trim());
        }

        if (!completedList.isEmpty()) {
            Set<Long> segIds = completedList.stream().map(UserDictationProgress::getSegmentId).collect(Collectors.toSet());
            Map<Long, Long> segToTest = segmentRepository.findAllById(segIds).stream()
                    .collect(Collectors.toMap(DictationSegment::getId, DictationSegment::getTestId));
            for (UserDictationProgress p : completedList) {
                Long tid = segToTest.get(p.getSegmentId());
                if (tid == null) continue;
                if ("FULL_TYPING".equalsIgnoreCase(p.getMode())) {
                    fullDoneByTest.merge(tid, 1, Integer::sum);
                } else {
                    fillDoneByTest.merge(tid, 1, Integer::sum);
                }
            }
        }

        return dictationTests.stream().map(t -> new DictationTestSummaryDto(
                t.getId(),
                t.getYear(),
                t.getTestNumber(),
                t.getSlug(),
                t.getTitle(),
                t.getDictationSegmentCount(),
                fillDoneByTest.getOrDefault(t.getId(), 0),
                fullDoneByTest.getOrDefault(t.getId(), 0)
        )).toList();
    }

    @Transactional(readOnly = true)
    public DictationTestDetailDto getTestDictation(String slugOrId, Integer partNumber, Long userId, String guestToken) {
        ExamTest test = resolveTest(slugOrId);

        List<DictationSegment> allSegments = segmentRepository
                .findByTestIdOrderByPartNumberAscQuestionStartAscSegmentIndexAsc(test.getId());

        Map<Integer, Integer> partCounts = new LinkedHashMap<>();
        for (int p = 1; p <= 4; p++) partCounts.put(p, 0);
        for (DictationSegment s : allSegments) {
            partCounts.merge(s.getPartNumber(), 1, Integer::sum);
        }

        List<DictationSegment> filtered = (partNumber != null && partNumber >= 1 && partNumber <= 4)
                ? allSegments.stream().filter(s -> s.getPartNumber().equals(partNumber)).toList()
                : allSegments;

        // Attach Part 1 photos and Part 3/4 graphics for visual context during dictation!
        Map<Integer, String> qImageMap = questionRepository
                .findByTestIdAndPartNumberInOrderByQuestionNumberAsc(test.getId(), List.of(1))
                .stream()
                .filter(q -> q.getImageUrl() != null && !q.getImageUrl().isBlank())
                .collect(Collectors.toMap(Question::getQuestionNumber, Question::getImageUrl, (a, b) -> a));

        Map<Integer, String> gImageMap = groupRepository
                .findByTestIdAndPartNumberInOrderByQuestionStartAsc(test.getId(), List.of(3, 4))
                .stream()
                .filter(g -> g.getImageUrl() != null && !g.getImageUrl().isBlank())
                .collect(Collectors.toMap(QuestionGroup::getQuestionStart, QuestionGroup::getImageUrl, (a, b) -> a));

        // Load user progress for filtered segments
        Map<String, UserDictationProgress> progMap = new HashMap<>();
        if (!filtered.isEmpty()) {
            List<Long> segIds = filtered.stream().map(DictationSegment::getId).toList();
            List<UserDictationProgress> progs = List.of();
            if (userId != null) {
                progs = progressRepository.findByUserIdAndSegmentIdIn(userId, segIds);
            } else if (guestToken != null && !guestToken.isBlank()) {
                progs = progressRepository.findByGuestTokenAndUserIdIsNullAndSegmentIdIn(guestToken.trim(), segIds);
            }
            for (UserDictationProgress p : progs) {
                progMap.put(p.getSegmentId() + ":" + p.getMode().toUpperCase(), p);
            }
        }

        List<DictationSegmentDto> dtos = filtered.stream().map(s -> {
            UserDictationProgress fill = progMap.get(s.getId() + ":FILL_BLANK");
            UserDictationProgress full = progMap.get(s.getId() + ":FULL_TYPING");
            String img = s.getPartNumber() == 1
                    ? qImageMap.get(s.getQuestionStart())
                    : (s.getPartNumber() >= 3 ? gImageMap.get(s.getQuestionStart()) : null);
            return new DictationSegmentDto(
                    s.getId(),
                    s.getPartNumber(),
                    s.getQuestionStart(),
                    s.getQuestionEnd(),
                    s.getSegmentIndex(),
                    s.getLabel(),
                    s.getTextEn(),
                    s.getTextVi(),
                    s.getBlanks(),
                    filterVocabForSegment(s.getTextEn(), s.getVocab()),
                    mediaStorageService.resolveAudioUrl(s.getAudioUrl()),
                    img,
                    fill != null && fill.isCompleted(),
                    fill != null ? fill.getAccuracyPercent() : 0,
                    full != null && full.isCompleted(),
                    full != null ? full.getAccuracyPercent() : 0
            );
        }).toList();

        return new DictationTestDetailDto(
                test.getId(),
                test.getYear(),
                test.getTestNumber(),
                test.getSlug(),
                test.getTitle(),
                partCounts,
                dtos
        );
    }

    @Transactional
    public DictationProgressResultDto saveProgress(SaveDictationProgressRequest req, Long userId, String guestToken) {
        if (userId == null && (guestToken == null || guestToken.isBlank())) {
            throw AppException.badRequest("Thiếu thông tin người dùng hoặc phiên khách");
        }
        DictationSegment seg = segmentRepository.findById(req.segmentId())
                .orElseThrow(() -> AppException.notFound("Không tìm thấy câu nghe chép"));

        String mode = "FULL_TYPING".equalsIgnoreCase(req.mode()) ? "FULL_TYPING" : "FILL_BLANK";
        int acc = Math.max(0, Math.min(100, req.accuracyPercent()));

        Optional<UserDictationProgress> existing = userId != null
                ? progressRepository.findByUserIdAndSegmentIdAndMode(userId, seg.getId(), mode)
                : progressRepository.findByGuestTokenAndUserIdIsNullAndSegmentIdAndMode(guestToken.trim(), seg.getId(), mode);

        UserDictationProgress entity = existing.orElseGet(() -> {
            UserDictationProgress n = new UserDictationProgress();
            n.setUserId(userId);
            n.setGuestToken(userId == null ? guestToken.trim() : null);
            n.setSegmentId(seg.getId());
            n.setMode(mode);
            n.setAttempts(0);
            return n;
        });

        entity.setAttempts((entity.getAttempts() != null ? entity.getAttempts() : 0) + 1);
        entity.setCompleted(entity.isCompleted() || req.completed());
        entity.setAccuracyPercent(Math.max(entity.getAccuracyPercent() != null ? entity.getAccuracyPercent() : 0, acc));
        if (req.lastAnswer() != null) {
            entity.setLastAnswer(req.lastAnswer());
        }
        entity.setUpdatedAt(Instant.now());
        entity = progressRepository.save(entity);
        if (userId != null) {
            activityService.recordStudyAction(userId, 1);
        }

        return new DictationProgressResultDto(
                entity.getSegmentId(),
                entity.getMode(),
                entity.isCompleted(),
                entity.getAccuracyPercent(),
                entity.getAttempts()
        );
    }

    private List<Map<String, String>> filterVocabForSegment(String textEn, List<Map<String, String>> rawVocab) {
        if (rawVocab == null || rawVocab.isEmpty() || textEn == null || textEn.isBlank()) {
            return List.of();
        }
        List<String> tokens = tokenizeEnglish(textEn);
        if (tokens.isEmpty()) return List.of();

        List<Map<String, String>> kept = new ArrayList<>();
        Set<String> seenWords = new HashSet<>();
        for (Map<String, String> item : rawVocab) {
            if (item == null) continue;
            String word = item.get("word");
            if (word == null || word.isBlank()) continue;
            String cleanWord = word.replaceAll("\\([^)]*\\)", "").trim();
            List<String> phraseTokens = tokenizeEnglish(cleanWord);
            if (phraseTokens.isEmpty()) continue;
            if (!matchesPhrase(tokens, phraseTokens)) continue;

            String dedupKey = cleanWord.toLowerCase();
            if (!seenWords.add(dedupKey)) continue;

            Map<String, String> copy = new LinkedHashMap<>(item);
            String meaning = copy.get("meaningVi");
            if (meaning != null) {
                copy.put("meaningVi", cleanDanglingMeaning(meaning));
            }
            kept.add(copy);
        }
        return kept;
    }

    private String cleanDanglingMeaning(String meaning) {
        String s = meaning.trim();
        int open = s.lastIndexOf('(');
        int close = s.lastIndexOf(')');
        if (open > close) {
            String trimmed = s.substring(0, open).trim();
            if (!trimmed.isEmpty()) {
                s = trimmed.replaceAll("[,;:\\-–]+$", "").trim();
            }
        }
        return s;
    }

    private List<String> tokenizeEnglish(String text) {
        String normalized = text.toLowerCase(Locale.ROOT)
                .replace('’', '\'')
                .replace('‘', '\'')
                .replace('-', ' ');
        String[] parts = NON_WORD.split(normalized);
        List<String> out = new ArrayList<>(parts.length);
        for (String p : parts) {
            String t = p.replaceAll("^'+|'+$", "");
            if (!t.isEmpty()) {
                out.add(t);
                // Also split common contractions like "he's" -> "he"
                int ap = t.indexOf('\'');
                if (ap > 0) {
                    out.add(t.substring(0, ap));
                }
            }
        }
        return out;
    }

    private boolean matchesPhrase(List<String> sentenceTokens, List<String> phraseTokens) {
        if (phraseTokens.size() == 1) {
            String target = phraseTokens.get(0);
            for (String tok : sentenceTokens) {
                if (matchesSingleWord(target, tok)) return true;
            }
            return false;
        }
        int n = sentenceTokens.size();
        for (int i = 0; i < n; i++) {
            if (!matchesSingleWord(phraseTokens.get(0), sentenceTokens.get(i))) continue;
            int prevIdx = i;
            boolean ok = true;
            for (int k = 1; k < phraseTokens.size(); k++) {
                boolean foundNext = false;
                int maxIdx = Math.min(n - 1, prevIdx + 3);
                for (int j = prevIdx + 1; j <= maxIdx; j++) {
                    if (matchesSingleWord(phraseTokens.get(k), sentenceTokens.get(j))) {
                        prevIdx = j;
                        foundNext = true;
                        break;
                    }
                }
                if (!foundNext) {
                    ok = false;
                    break;
                }
            }
            if (ok) return true;
        }
        return false;
    }

    private boolean matchesSingleWord(String vocabWord, String sentenceToken) {
        if (vocabWord.equals(sentenceToken)) return true;
        Set<String> irregular = IRREGULAR_FORMS.get(vocabWord);
        if (irregular != null && irregular.contains(sentenceToken)) return true;

        if (sentenceToken.equals(vocabWord + "s")
                || sentenceToken.equals(vocabWord + "es")
                || sentenceToken.equals(vocabWord + "ed")
                || sentenceToken.equals(vocabWord + "d")
                || sentenceToken.equals(vocabWord + "ing")
                || sentenceToken.equals(vocabWord + "er")
                || sentenceToken.equals(vocabWord + "est")
                || sentenceToken.equals(vocabWord + "ly")) {
            return true;
        }
        int len = vocabWord.length();
        if (len >= 3) {
            char last = vocabWord.charAt(len - 1);
            String stem = vocabWord.substring(0, len - 1);
            if (last == 'e') {
                if (sentenceToken.equals(stem + "ing")
                        || sentenceToken.equals(stem + "ed")
                        || sentenceToken.equals(stem + "er")
                        || sentenceToken.equals(stem + "est")) {
                    return true;
                }
            } else if (last == 'y') {
                if (sentenceToken.equals(stem + "ies")
                        || sentenceToken.equals(stem + "ied")
                        || sentenceToken.equals(stem + "ier")
                        || sentenceToken.equals(stem + "ily")) {
                    return true;
                }
            } else if ("bcdfglmnprstz".indexOf(last) >= 0) {
                String doubled = vocabWord + last;
                if (sentenceToken.equals(doubled + "ing")
                        || sentenceToken.equals(doubled + "ed")
                        || sentenceToken.equals(doubled + "er")) {
                    return true;
                }
            }
        }
        return false;
    }

    private ExamTest resolveTest(String slugOrId) {
        if (slugOrId.matches("\\d+")) {
            return testRepository.findById(Long.parseLong(slugOrId))
                    .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề"));
        }
        return testRepository.findBySlug(slugOrId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy bộ đề: " + slugOrId));
    }
}
