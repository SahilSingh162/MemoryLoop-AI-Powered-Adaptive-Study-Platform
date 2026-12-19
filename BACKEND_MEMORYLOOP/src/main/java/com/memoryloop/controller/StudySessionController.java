package com.memoryloop.controller;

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
@RequestMapping("/schedule/tasks")
public class StudySessionController {

    private final JdbcTemplate jdbc;

    public StudySessionController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record SessionRequest(
            Integer actual_minutes,
            String completion_status,
            String understanding_level
    ) {}

    @PutMapping("/{taskId}/session")
    @Transactional
    public Map<String, Object> saveSession(
            @PathVariable Long taskId,
            @RequestBody SessionRequest request,
            Authentication authentication) {

        Long userId = (Long) authentication.getPrincipal();

        if (request.actual_minutes() == null ||
                request.actual_minutes() < 1 ||
                request.actual_minutes() > 1440) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid study duration");
        }

        String status = request.completion_status() == null
                ? ""
                : request.completion_status().trim()
                         .toUpperCase(Locale.ROOT);

        String understanding = request.understanding_level() == null
                ? ""
                : request.understanding_level().trim()
                         .toUpperCase(Locale.ROOT);

        if (!Set.of("COMPLETED", "PARTIAL").contains(status)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid completion status");
        }

        if (!Set.of("LOW", "MEDIUM", "HIGH")
                .contains(understanding)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid understanding level");
        }

        jdbc.queryForObject("""
                SELECT id FROM users
                WHERE id = ?
                FOR UPDATE
                """, Long.class, userId);

        List<Map<String, Object>> tasks = jdbc.queryForList("""
                SELECT st.id,
                       st.topic_id,
                       st.task_type,
                       st.planned_minutes,
                       TO_CHAR(sd.study_date, 'YYYY-MM-DD')
                           AS study_date
                FROM study_tasks st
                JOIN study_days sd ON sd.id = st.study_day_id
                JOIN topics t ON t.id = st.topic_id
                JOIN subjects s ON s.id = t.subject_id
                WHERE st.id = ?
                AND sd.user_id = ?
                AND s.user_id = ?
                AND t.is_active = TRUE AND t.is_confirmed = TRUE
                AND sd.study_date < s.exam_date
                """, taskId, userId, userId);

        if (tasks.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Study task not found");
        }

        Map<String, Object> task = tasks.get(0);

        Long topicId =
                ((Number) task.get("topic_id")).longValue();

        String taskType = task.get("task_type").toString();

        LocalDate studyDate = LocalDate.parse(
                task.get("study_date").toString());

        LocalDate today = LocalDate.now(
                ZoneId.of("Asia/Kolkata"));

        if (studyDate.isAfter(today)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Cannot complete a future study task");
        }

        String activityType = switch (taskType) {

            case "FIRST_STUDY" -> "STUDY";
            case "REVISION" -> "REVISION";
            case "QUIZ" -> "QUIZ";
            case "FLASHCARD" -> "FLASHCARD";

            default -> throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid task type");
        };

        Long existingMinutes = jdbc.queryForObject("""
                SELECT COALESCE(SUM(actual_minutes), 0)
                FROM study_sessions
                WHERE user_id = ?
                AND studied_on = ?
                AND (task_id IS NULL OR task_id <> ?)
                """,
                Long.class,
                userId,
                Date.valueOf(studyDate),
                taskId);

        if (existingMinutes + request.actual_minutes() > 1440) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Total daily study time cannot exceed 24 hours");
        }

        Map<String, Object> session = jdbc.queryForMap("""
                INSERT INTO study_sessions (
                    user_id,
                    topic_id,
                    task_id,
                    activity_type,
                    actual_minutes,
                    completion_status,
                    understanding_level,
                    studied_on
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)

                ON CONFLICT (task_id)
                DO UPDATE SET
                    actual_minutes = EXCLUDED.actual_minutes,
                    completion_status = EXCLUDED.completion_status,
                    understanding_level = EXCLUDED.understanding_level

                RETURNING id,
                          task_id,
                          topic_id,
                          activity_type,
                          actual_minutes,
                          completion_status,
                          understanding_level
                """,
                userId,
                topicId,
                taskId,
                activityType,
                request.actual_minutes(),
                status,
                understanding,
                Date.valueOf(studyDate));

        return Map.of(
                "message", "Study session saved successfully",
                "session", session
        );
    }
}