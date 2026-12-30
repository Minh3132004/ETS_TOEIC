package com.etstoeic.dto;

import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class NoteDtos {
    private NoteDtos() {}

    public record UserNoteDto(
            Long id,
            String title,
            String content,
            String color,
            boolean pinned,
            String pagePath,
            String pageLabel,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record SaveNoteRequest(
            @Size(max = 200) String title,
            @Size(max = 20000) String content,
            @Size(max = 20) String color,
            Boolean pinned,
            @Size(max = 300) String pagePath,
            @Size(max = 200) String pageLabel
    ) {}
}
