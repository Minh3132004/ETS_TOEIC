package com.etstoeic.service;

import com.etstoeic.common.AppException;
import com.etstoeic.dto.NoteDtos.*;
import com.etstoeic.entity.UserNote;
import com.etstoeic.repository.UserNoteRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class NoteService {
    private static final Set<String> ALLOWED_COLORS = Set.of("default", "yellow", "blue", "green", "pink");

    private final UserNoteRepository noteRepository;

    public NoteService(UserNoteRepository noteRepository) {
        this.noteRepository = noteRepository;
    }

    @Transactional(readOnly = true)
    public List<UserNoteDto> listNotes(String q, Long userId, String guestToken) {
        List<UserNote> notes;
        if (userId != null) {
            notes = noteRepository.findByUserIdOrderByPinnedDescUpdatedAtDesc(userId);
        } else if (guestToken != null && !guestToken.isBlank()) {
            notes = noteRepository.findByGuestTokenAndUserIdIsNullOrderByPinnedDescUpdatedAtDesc(guestToken.trim());
        } else {
            return List.of();
        }

        String qNorm = q != null ? q.trim().toLowerCase() : "";
        return notes.stream()
                .filter(n -> qNorm.isEmpty()
                        || (n.getTitle() != null && n.getTitle().toLowerCase().contains(qNorm))
                        || (n.getContent() != null && n.getContent().toLowerCase().contains(qNorm))
                        || (n.getPageLabel() != null && n.getPageLabel().toLowerCase().contains(qNorm)))
                .map(NoteService::toDto)
                .toList();
    }

    @Transactional
    public UserNoteDto createNote(SaveNoteRequest req, Long userId, String guestToken) {
        if (userId == null && (guestToken == null || guestToken.isBlank())) {
            throw AppException.badRequest("Thiếu thông tin người dùng hoặc phiên khách");
        }
        Instant now = Instant.now();
        UserNote note = new UserNote();
        note.setUserId(userId);
        note.setGuestToken(userId == null ? guestToken.trim() : null);
        note.setTitle(req.title() != null ? req.title().trim() : "");
        note.setContent(req.content() != null ? req.content() : "");
        note.setColor(normalizeColor(req.color()));
        note.setPinned(Boolean.TRUE.equals(req.pinned()));
        note.setPagePath(trimToNull(req.pagePath()));
        note.setPageLabel(trimToNull(req.pageLabel()));
        note.setCreatedAt(now);
        note.setUpdatedAt(now);
        return toDto(noteRepository.save(note));
    }

    @Transactional
    public UserNoteDto updateNote(Long noteId, SaveNoteRequest req, Long userId, String guestToken) {
        UserNote note = loadAuthorizedNote(noteId, userId, guestToken);
        if (req.title() != null) {
            note.setTitle(req.title().trim());
        }
        if (req.content() != null) {
            note.setContent(req.content());
        }
        if (req.color() != null) {
            note.setColor(normalizeColor(req.color()));
        }
        if (req.pinned() != null) {
            note.setPinned(req.pinned());
        }
        if (req.pagePath() != null) {
            note.setPagePath(trimToNull(req.pagePath()));
        }
        if (req.pageLabel() != null) {
            note.setPageLabel(trimToNull(req.pageLabel()));
        }
        note.setUpdatedAt(Instant.now());
        return toDto(noteRepository.save(note));
    }

    @Transactional
    public void deleteNote(Long noteId, Long userId, String guestToken) {
        UserNote note = loadAuthorizedNote(noteId, userId, guestToken);
        noteRepository.delete(note);
    }

    private UserNote loadAuthorizedNote(Long noteId, Long userId, String guestToken) {
        UserNote note = noteRepository.findById(noteId)
                .orElseThrow(() -> AppException.notFound("Không tìm thấy ghi chú"));
        if (note.getUserId() != null) {
            if (!Objects.equals(note.getUserId(), userId)) {
                throw AppException.forbidden("Bạn không có quyền truy cập ghi chú này");
            }
        } else {
            if (guestToken == null || !Objects.equals(note.getGuestToken(), guestToken.trim())) {
                throw AppException.forbidden("Bạn không có quyền truy cập ghi chú này");
            }
        }
        return note;
    }

    private String normalizeColor(String c) {
        if (c == null) return "default";
        String norm = c.trim().toLowerCase();
        return ALLOWED_COLORS.contains(norm) ? norm : "default";
    }

    private String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    private static UserNoteDto toDto(UserNote n) {
        return new UserNoteDto(
                n.getId(),
                n.getTitle(),
                n.getContent(),
                n.getColor(),
                n.isPinned(),
                n.getPagePath(),
                n.getPageLabel(),
                n.getCreatedAt(),
                n.getUpdatedAt()
        );
    }
}
