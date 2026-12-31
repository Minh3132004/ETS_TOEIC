package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.VocabDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.VocabService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/vocab")
public class VocabController {
    private final VocabService vocabService;

    public VocabController(VocabService vocabService) {
        this.vocabService = vocabService;
    }

    @GetMapping("/dictionary")
    public ApiResponse<Map<String, Object>> searchDictionary(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String cefr,
            @RequestParam(required = false) Integer part,
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Long testId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        Page<VocabEntryDto> res = vocabService.searchDictionary(q, cefr, part, year, testId, page, size, userId);
        return ApiResponse.ok(Map.of(
                "items", res.getContent(),
                "page", res.getNumber(),
                "size", res.getSize(),
                "totalElements", res.getTotalElements(),
                "totalPages", res.getTotalPages()
        ));
    }

    @PostMapping("/dictionary/year/{year}/add-flashcards")
    public ApiResponse<Map<String, Object>> addDictionaryYearToFlashcards(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable int year
    ) {
        int added = vocabService.addDictionaryYearToFlashcards(user.id(), year);
        return ApiResponse.ok(
                "Đã lưu " + added + " từ mới của bộ TOEIC " + year + " vào Sổ từ của tôi",
                Map.of("year", year, "addedCount", added)
        );
    }

    @GetMapping("/common1000")
    public ApiResponse<CommonVocabOverviewDto> common1000(
            @RequestParam(required = false) Integer unit,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String pos,
            @RequestParam(required = false) String letter,
            @RequestParam(required = false) Boolean unlearnedOnly,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(vocabService.getCommon1000(unit, q, pos, letter, unlearnedOnly, userId));
    }

    @PostMapping("/common1000/{id}/toggle-mastered")
    public ApiResponse<Map<String, Object>> toggleCommonMastered(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id
    ) {
        boolean mastered = vocabService.toggleCommonMastered(user.id(), id);
        return ApiResponse.ok(Map.of("id", id, "mastered", mastered));
    }

    @PostMapping("/common1000/unit/{unit}/add-flashcards")
    public ApiResponse<Map<String, Object>> addUnitToFlashcards(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Integer unit
    ) {
        int added = vocabService.addCommonUnitToFlashcards(user.id(), unit);
        return ApiResponse.ok("Đã nạp " + added + " từ mới vào Sổ Flashcard SM-2", Map.of("unit", unit, "addedCount", added));
    }

    @GetMapping("/notebook")
    public ApiResponse<List<UserVocabDto>> notebook(@AuthenticationPrincipal UserPrincipal user) {
        return ApiResponse.ok(vocabService.listNotebook(user.id()));
    }

    @GetMapping("/notebook/page")
    public ApiResponse<Map<String, Object>> notebookPage(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        Page<UserVocabDto> res = vocabService.listNotebookPage(user.id(), page, size);
        return ApiResponse.ok(Map.of(
                "items", res.getContent(),
                "page", res.getNumber(),
                "size", res.getSize(),
                "totalElements", res.getTotalElements(),
                "totalPages", res.getTotalPages()
        ));
    }

    @GetMapping("/due")
    public ApiResponse<List<UserVocabDto>> due(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(defaultValue = "80") int limit
    ) {
        return ApiResponse.ok(vocabService.listDueFlashcards(user.id(), limit));
    }

    @GetMapping("/stats")
    public ApiResponse<VocabStatsDto> stats(@AuthenticationPrincipal UserPrincipal user) {
        return ApiResponse.ok(vocabService.getStats(user.id()));
    }

    @PostMapping("/notebook")
    public ApiResponse<UserVocabDto> save(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody SaveUserVocabRequest req
    ) {
        return ApiResponse.ok("Đã lưu vào sổ từ vựng", vocabService.saveToNotebook(user.id(), req));
    }

    @DeleteMapping("/notebook/{id}")
    public ApiResponse<Void> remove(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id
    ) {
        vocabService.deleteFromNotebook(user.id(), id);
        return ApiResponse.ok("Đã xóa khỏi sổ từ vựng", null);
    }

    @DeleteMapping("/notebook")
    public ApiResponse<Map<String, Object>> clearNotebook(@AuthenticationPrincipal UserPrincipal user) {
        int deleted = vocabService.clearNotebook(user.id());
        return ApiResponse.ok("Đã xóa toàn bộ sổ từ vựng", Map.of("deletedCount", deleted));
    }

    @PostMapping("/notebook/{id}/review")
    public ApiResponse<UserVocabDto> review(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody FlashcardReviewRequest req
    ) {
        return ApiResponse.ok(vocabService.reviewFlashcard(user.id(), id, req.quality()));
    }
}
