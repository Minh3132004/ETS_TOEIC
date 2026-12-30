package com.etstoeic.service;

import com.etstoeic.dto.AnalyticsDtos.ActivityDayDto;
import com.etstoeic.dto.AnalyticsDtos.ActivityHeatmapDto;
import com.etstoeic.entity.User;
import com.etstoeic.entity.UserDailyActivity;
import com.etstoeic.repository.UserDailyActivityRepository;
import com.etstoeic.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

@Service
public class ActivityService {
    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final UserDailyActivityRepository activityRepository;
    private final UserRepository userRepository;
    private final EntityManager entityManager;

    public ActivityService(
            UserDailyActivityRepository activityRepository,
            UserRepository userRepository,
            EntityManager entityManager
    ) {
        this.activityRepository = activityRepository;
        this.userRepository = userRepository;
        this.entityManager = entityManager;
    }

    /**
     * Marks today as an active/logged-in day for the user (idempotent: keeps login_count >= 1).
     */
    @Transactional
    public void recordDailyCheckIn(Long userId) {
        if (userId == null) return;
        LocalDate today = LocalDate.now(VN_ZONE);
        entityManager.createNativeQuery("""
                INSERT INTO user_daily_activity (user_id, activity_date, login_count, study_actions, updated_at)
                VALUES (:uid, :dt, 1, 0, NOW())
                ON CONFLICT (user_id, activity_date) DO UPDATE
                SET login_count = GREATEST(user_daily_activity.login_count, 1),
                    updated_at = NOW()
                """)
                .setParameter("uid", userId)
                .setParameter("dt", today)
                .executeUpdate();
    }

    /**
     * Increments today's study action count (tests submitted, dictation completed, flashcards reviewed, grammar done).
     */
    @Transactional
    public void recordStudyAction(Long userId, int delta) {
        if (userId == null || delta <= 0) return;
        LocalDate today = LocalDate.now(VN_ZONE);
        entityManager.createNativeQuery("""
                INSERT INTO user_daily_activity (user_id, activity_date, login_count, study_actions, updated_at)
                VALUES (:uid, :dt, 1, :delta, NOW())
                ON CONFLICT (user_id, activity_date) DO UPDATE
                SET login_count = GREATEST(user_daily_activity.login_count, 1),
                    study_actions = user_daily_activity.study_actions + :delta,
                    updated_at = NOW()
                """)
                .setParameter("uid", userId)
                .setParameter("dt", today)
                .setParameter("delta", delta)
                .executeUpdate();
    }

    @Transactional(readOnly = true)
    public ActivityHeatmapDto getHeatmap(Long userId, Integer year) {
        LocalDate today = LocalDate.now(VN_ZONE);
        LocalDate startDate;
        LocalDate endDate;
        Integer resolvedYear = (year != null && year >= 2020 && year <= today.getYear()) ? year : null;

        if (resolvedYear != null) {
            startDate = LocalDate.of(resolvedYear, 1, 1);
            endDate = LocalDate.of(resolvedYear, 12, 31);
        } else {
            // Rolling 52 weeks + current partial week (like GitHub's default "last year" view)
            endDate = today;
            startDate = today.minusDays(364);
        }

        if (userId == null) {
            return buildResponse(null, List.of(today.getYear()), startDate, endDate, Map.of(), Set.of(), today);
        }

        List<UserDailyActivity> allRows = activityRepository.findByUserIdOrderByActivityDateAsc(userId);
        Map<LocalDate, UserDailyActivity> byDate = new HashMap<>();
        Set<LocalDate> activeDatesAllTime = new HashSet<>();
        int minYear = today.getYear();

        Optional<User> optUser = userRepository.findById(userId);
        if (optUser.isPresent() && optUser.get().getCreatedAt() != null) {
            minYear = Math.min(minYear, optUser.get().getCreatedAt().atZone(VN_ZONE).getYear());
        }

        for (UserDailyActivity row : allRows) {
            byDate.put(row.getActivityDate(), row);
            int total = safeInt(row.getLoginCount()) + safeInt(row.getStudyActions());
            if (total > 0) {
                activeDatesAllTime.add(row.getActivityDate());
            }
            minYear = Math.min(minYear, row.getActivityDate().getYear());
        }

        List<Integer> availableYears = new ArrayList<>();
        for (int y = today.getYear(); y >= minYear; y--) {
            availableYears.add(y);
        }

        return buildResponse(resolvedYear, availableYears, startDate, endDate, byDate, activeDatesAllTime, today);
    }

    private ActivityHeatmapDto buildResponse(
            Integer year,
            List<Integer> availableYears,
            LocalDate startDate,
            LocalDate endDate,
            Map<LocalDate, UserDailyActivity> byDate,
            Set<LocalDate> activeDatesAllTime,
            LocalDate today
    ) {
        List<ActivityDayDto> days = new ArrayList<>();
        int totalActivities = 0;
        int activeDays = 0;

        for (LocalDate d = startDate; !d.isAfter(endDate); d = d.plusDays(1)) {
            UserDailyActivity row = byDate.get(d);
            int logins = row != null ? safeInt(row.getLoginCount()) : 0;
            int study = row != null ? safeInt(row.getStudyActions()) : 0;
            int total = logins + study;
            if (total > 0) {
                totalActivities += total;
                activeDays++;
            }
            days.add(new ActivityDayDto(
                    d.toString(),
                    total,
                    logins,
                    study,
                    computeLevel(total)
            ));
        }

        // Compute current streak (up to today, allowing today not yet checked in if yesterday was active)
        int currentStreak = 0;
        LocalDate cursor = activeDatesAllTime.contains(today) ? today : today.minusDays(1);
        while (activeDatesAllTime.contains(cursor)) {
            currentStreak++;
            cursor = cursor.minusDays(1);
        }

        // Compute longest all-time streak
        int longestStreak = 0;
        if (!activeDatesAllTime.isEmpty()) {
            List<LocalDate> sorted = new ArrayList<>(activeDatesAllTime);
            Collections.sort(sorted);
            int run = 0;
            LocalDate prev = null;
            for (LocalDate d : sorted) {
                if (prev != null && prev.plusDays(1).equals(d)) {
                    run++;
                } else {
                    run = 1;
                }
                if (run > longestStreak) longestStreak = run;
                prev = d;
            }
        }

        return new ActivityHeatmapDto(
                year,
                availableYears,
                totalActivities,
                activeDays,
                currentStreak,
                longestStreak,
                startDate.toString(),
                endDate.toString(),
                days
        );
    }

    private int computeLevel(int total) {
        if (total <= 0) return 0;
        if (total == 1) return 1;
        if (total <= 4) return 2;
        if (total <= 9) return 3;
        return 4;
    }

    private int safeInt(Integer v) {
        return v != null ? v : 0;
    }
}
