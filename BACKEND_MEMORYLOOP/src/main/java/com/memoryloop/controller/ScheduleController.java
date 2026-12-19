package com.memoryloop.controller;

import com.memoryloop.service.SpacedRepetition;

import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.time.ZoneId;
import java.sql.Date;
import java.util.*;

@RestController
@RequestMapping("/schedule")
public class ScheduleController {

    private final JdbcTemplate jdbc;
    private final SpacedRepetition spacedRepetition;

    public ScheduleController(
            JdbcTemplate jdbc,
            SpacedRepetition spacedRepetition) {

        this.jdbc = jdbc;
        this.spacedRepetition = spacedRepetition;
    }

    public record ScheduleRequest(
            List<Long> subject_ids,
            List<Long> topic_ids,
            LocalDate study_date,
            Integer available_minutes
    ) {}

    public record StudySettings(
            Integer daily_study_minutes
    ) {}

    private record StudyTask(
            Long topicId,
            String taskType,
            int minutes,
            int priority,
            LocalDate examDate,
            double score
    ) {}

    private LocalDate today() {
        return LocalDate.now(ZoneId.of("Asia/Kolkata"));
    }

    private ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST, message);
    }

    private void validateMinutes(int minutes) {
        if (minutes < 1 || minutes > 1440) {
            throw badRequest(
                    "Study minutes must be between 1 and 1440");
        }
    }

    @PostMapping("/reviews/refresh")
    public Map<String, Object> refreshReviews(
            Authentication authentication) {

        Long userId = (Long) authentication.getPrincipal();

        List<Map<String, Object>> reviews =
                spacedRepetition.refreshReviews(userId);

        return Map.of(
                "message", "Revision schedule updated successfully",
                "total_topics", reviews.size(),
                "topics", reviews
        );
    }

    @PutMapping("/settings")
    public Map<String, Object> updateSettings(
            @RequestBody StudySettings request,
            Authentication authentication) {

        Long userId = (Long) authentication.getPrincipal();

        if (request.daily_study_minutes() == null) {
            throw badRequest("Daily study minutes are required");
        }

        int minutes = request.daily_study_minutes();

        validateMinutes(minutes);

        jdbc.update("""
                UPDATE users
                SET daily_study_minutes = ?
                WHERE id = ?
                """, minutes, userId);

        return Map.of(
                "message", "Study settings updated successfully",
                "daily_study_minutes", minutes
        );
    }

    @PostMapping("/generate")
    @Transactional
    public Map<String, Object> generateSchedule(
            @RequestBody ScheduleRequest request,
            Authentication authentication) {

        Long userId = (Long) authentication.getPrincipal();

        if (request.subject_ids() == null ||
                request.subject_ids().isEmpty()) {

            throw badRequest("Select at least one subject");
        }

        LocalDate studyDate = request.study_date() == null
                ? today()
                : request.study_date();

        if (studyDate.isBefore(today())) {
            throw badRequest("Cannot generate a schedule for a past date");
        }

        Integer defaultMinutes = jdbc.queryForObject("""
                SELECT COALESCE(daily_study_minutes, 120)
                FROM users
                WHERE id = ?
                FOR UPDATE
                """, Integer.class, userId);

        int availableMinutes = request.available_minutes() == null
                ? defaultMinutes
                : request.available_minutes();

        validateMinutes(availableMinutes);

        Set<Long> selectedSubjects =
                new HashSet<>(request.subject_ids());

        Set<Long> selectedTopics = request.topic_ids() == null
                ? new HashSet<>()
                : new HashSet<>(request.topic_ids());

        List<Map<String, Object>> subjects = jdbc.queryForList("""
                SELECT id,
                       TO_CHAR(exam_date, 'YYYY-MM-DD') AS exam_date
                FROM subjects
                WHERE user_id = ?
                """, userId);

        Set<Long> ownedSubjects = new HashSet<>();

        for (Map<String, Object> subject : subjects) {

            Long subjectId =
                    ((Number) subject.get("id")).longValue();

            ownedSubjects.add(subjectId);

            if (selectedSubjects.contains(subjectId)) {

                LocalDate examDate = LocalDate.parse(
                        subject.get("exam_date").toString());

                if (!studyDate.isBefore(examDate)) {
                    throw badRequest(
                            "Study date must be before the exam date");
                }
            }
        }

        if (!ownedSubjects.containsAll(selectedSubjects)) {
            throw badRequest("Invalid subject selection");
        }

        List<Map<String, Object>> reviews =
                spacedRepetition.refreshReviews(userId);

        Set<Long> validTopics = new HashSet<>();
        Set<Long> validSubjects = new HashSet<>();

        for (Map<String, Object> topic : reviews) {

            Long subjectId =
                    ((Number) topic.get("subject_id")).longValue();

            if (selectedSubjects.contains(subjectId)) {

                validSubjects.add(subjectId);

                validTopics.add(
                        ((Number) topic.get("id")).longValue());
            }
        }

        if (!validSubjects.containsAll(selectedSubjects)) {
            throw badRequest(
                    "Complete topic confirmation for selected subjects");
        }

        if (!validTopics.containsAll(selectedTopics)) {
            throw badRequest("Invalid or unconfirmed topic selection");
        }

        Set<Long> studiedTopics = new HashSet<>(
                jdbc.queryForList("""
                        SELECT DISTINCT topic_id
                        FROM study_sessions
                        WHERE user_id = ?
                        AND activity_type = 'STUDY'
                        AND completion_status = 'COMPLETED'
                        AND studied_on <= ?
                        """, Long.class,
                        userId, Date.valueOf(studyDate))
        );

        List<StudyTask> candidates = new ArrayList<>();

        for (Map<String, Object> topic : reviews) {

            Long topicId =
                    ((Number) topic.get("id")).longValue();

            Long subjectId =
                    ((Number) topic.get("subject_id")).longValue();

            if (!selectedSubjects.contains(subjectId)) {
                continue;
            }

            if (!selectedTopics.isEmpty() &&
                    !selectedTopics.contains(topicId)) {
                continue;
            }

            LocalDate examDate = LocalDate.parse(
                    topic.get("exam_date").toString());

            Object scoreValue = topic.get("latest_score");
            Object reviewValue = topic.get("next_review_date");

            double score = scoreValue == null
                    ? 0
                    : ((Number) scoreValue).doubleValue();

            LocalDate nextReview = reviewValue == null
                    ? null
                    : LocalDate.parse(reviewValue.toString());

            if (scoreValue == null) {

                if (studiedTopics.contains(topicId)) {

                    candidates.add(new StudyTask(
                            topicId, "QUIZ", 20,
                            1, examDate, score));

                } else {

                    candidates.add(new StudyTask(
                            topicId, "FIRST_STUDY", 40,
                            1, examDate, score));
                }

            } else if (nextReview != null &&
                    !nextReview.isAfter(studyDate)) {

                candidates.add(new StudyTask(
                        topicId, "REVISION", 30,
                        0, examDate, score));

            } else if (selectedTopics.contains(topicId)) {

                candidates.add(new StudyTask(
                        topicId, "REVISION", 30,
                        2, examDate, score));
            }
        }

        candidates.sort(
                Comparator.comparingInt(StudyTask::priority)
                        .thenComparing(StudyTask::examDate)
                        .thenComparingDouble(StudyTask::score)
                        .thenComparingLong(StudyTask::topicId)
        );

        Date date = Date.valueOf(studyDate);

        jdbc.update("""
                INSERT INTO study_days
                    (user_id, study_date, available_minutes)
                VALUES (?, ?, ?)
                ON CONFLICT (user_id, study_date)
                DO NOTHING
                """, userId, date, availableMinutes);

        Long dayId = jdbc.queryForObject("""
                SELECT id
                FROM study_days
                WHERE user_id = ? AND study_date = ?
                """, Long.class, userId, date);

        jdbc.update("""
                DELETE FROM study_tasks st
                WHERE st.study_day_id = ?
                AND NOT EXISTS (
                    SELECT 1
                    FROM study_sessions ss
                    WHERE ss.task_id = st.id
                )
                """, dayId);

        Integer usedMinutes = jdbc.queryForObject("""
                SELECT COALESCE(SUM(planned_minutes), 0)
                FROM study_tasks
                WHERE study_day_id = ?
                """, Integer.class, dayId);

        if (usedMinutes > availableMinutes) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Available time is less than previously logged tasks");
        }

        jdbc.update("""
                UPDATE study_days
                SET available_minutes = ?
                WHERE id = ?
                """, availableMinutes, dayId);

        Set<Long> scheduledTopics = new HashSet<>(
                jdbc.queryForList("""
                        SELECT topic_id
                        FROM study_tasks
                        WHERE study_day_id = ?
                        """, Long.class, dayId)
        );

        int unscheduledTasks = 0;

        for (StudyTask task : candidates) {

            if (scheduledTopics.contains(task.topicId())) {
                continue;
            }

            if (usedMinutes + task.minutes() > availableMinutes) {
                unscheduledTasks++;
                continue;
            }

            jdbc.update("""
                    INSERT INTO study_tasks
                        (study_day_id, topic_id,
                         task_type, planned_minutes)
                    VALUES (?, ?, ?, ?)
                    """,
                    dayId,
                    task.topicId(),
                    task.taskType(),
                    task.minutes());

            usedMinutes += task.minutes();
            scheduledTopics.add(task.topicId());
        }

        Map<String, Object> result = readSchedule(userId, studyDate);

        result.put("message", "Study schedule generated successfully");
        result.put("unscheduled_tasks", unscheduledTasks);

        return result;
    }

    @GetMapping
    public Map<String, Object> getSchedule(
            @RequestParam(required = false) LocalDate date,
            Authentication authentication) {

        Long userId = (Long) authentication.getPrincipal();

        return readSchedule(
                userId,
                date == null ? today() : date);
    }

    private Map<String, Object> readSchedule(
            Long userId, LocalDate studyDate) {

        List<Map<String, Object>> days = jdbc.queryForList("""
                SELECT id, available_minutes
                FROM study_days
                WHERE user_id = ? AND study_date = ?
                """, userId, Date.valueOf(studyDate));

        Map<String, Object> result = new LinkedHashMap<>();

        result.put("study_date", studyDate.toString());

        if (days.isEmpty()) {

            result.put("message", "No schedule generated for this date");
            result.put("tasks", List.of());

            return result;
        }

        Long dayId = ((Number) days.get(0).get("id")).longValue();

        int availableMinutes =
                ((Number) days.get(0)
                        .get("available_minutes")).intValue();

        List<Map<String, Object>> tasks = jdbc.queryForList("""
                SELECT st.id,
                       s.subject_name,
                       t.id AS topic_id,
                       t.topic_name,
                       st.task_type,
                        st.planned_minutes,
                        ss.actual_minutes,
                        ss.understanding_level,
                        COALESCE(ss.completion_status, 'PENDING')
                        AS completion_status
                    FROM study_tasks st
                JOIN topics t ON t.id = st.topic_id
                JOIN subjects s ON s.id = t.subject_id
                LEFT JOIN study_sessions ss
                    ON ss.task_id = st.id
                    AND ss.user_id = ?
                WHERE st.study_day_id = ?
                ORDER BY st.id
                """, userId, dayId);

        int plannedMinutes = tasks.stream()
                .mapToInt(task -> ((Number)
                        task.get("planned_minutes")).intValue())
                .sum();

        result.put("study_day_id", dayId);
        result.put("available_minutes", availableMinutes);
        result.put("planned_minutes", plannedMinutes);
        result.put("remaining_minutes",
                availableMinutes - plannedMinutes);
        result.put("total_tasks", tasks.size());
        result.put("tasks", tasks);

        return result;
    }
}