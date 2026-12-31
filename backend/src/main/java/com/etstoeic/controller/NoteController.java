package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.NoteDtos.*;
import com.etstoeic.infrastructure.security.UserPrincipal;
import com.etstoeic.service.NoteService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/notes")
public class NoteController {
    private final NoteService noteService;

    public NoteController(NoteService noteService) {
        this.noteService = noteService;
    }

    @GetMapping
    public ApiResponse<List<UserNoteDto>> list(
            @RequestParam(required = false) String q,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok(noteService.listNotes(q, userId, guestToken));
    }

    @PostMapping
    public ApiResponse<UserNoteDto> create(
            @Valid @RequestBody SaveNoteRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok("Đã tạo ghi chú", noteService.createNote(req, userId, guestToken));
    }

    @PutMapping("/{id}")
    public ApiResponse<UserNoteDto> update(
            @PathVariable Long id,
            @Valid @RequestBody SaveNoteRequest req,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        return ApiResponse.ok("Đã lưu ghi chú", noteService.updateNote(id, req, userId, guestToken));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(
            @PathVariable Long id,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        Long userId = user != null ? user.id() : null;
        noteService.deleteNote(id, userId, guestToken);
        return ApiResponse.ok("Đã xóa ghi chú", null);
    }
}
