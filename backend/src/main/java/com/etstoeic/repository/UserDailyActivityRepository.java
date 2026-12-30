package com.etstoeic.repository;

import com.etstoeic.entity.UserDailyActivity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface UserDailyActivityRepository extends JpaRepository<UserDailyActivity, Long> {
    List<UserDailyActivity> findByUserIdOrderByActivityDateAsc(Long userId);
    List<UserDailyActivity> findByUserIdAndActivityDateBetweenOrderByActivityDateAsc(
            Long userId, LocalDate start, LocalDate end
    );
}
