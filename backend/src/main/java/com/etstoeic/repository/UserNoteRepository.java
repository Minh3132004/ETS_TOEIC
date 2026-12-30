package com.etstoeic.repository;

import com.etstoeic.entity.UserNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserNoteRepository extends JpaRepository<UserNote, Long> {
    List<UserNote> findByUserIdOrderByPinnedDescUpdatedAtDesc(Long userId);
    List<UserNote> findByGuestTokenAndUserIdIsNullOrderByPinnedDescUpdatedAtDesc(String guestToken);
}
