package com.memoryloop.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.DuplicateKeyException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.FutureOrPresent;

import java.time.LocalDate;
import com.memoryloop.service.MaterialFiles;
import com.memoryloop.service.SpacedRepetition;
import jakarta.validation.constraints.Pattern;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/subjects")
public class SubjectController {

    private final JdbcTemplate jdbcTemplate;

    private final MaterialFiles files;
    private final SpacedRepetition scheduler;

    public SubjectController(JdbcTemplate jdbcTemplate, MaterialFiles files, SpacedRepetition scheduler) {
        this.files = files;
        this.scheduler = scheduler;
        this.jdbcTemplate = jdbcTemplate;
    }

    public record SubjectRequest(

        @NotBlank
        @Size(max = 150)
        String subject_name,

        @NotNull
        @FutureOrPresent
        LocalDate exam_date,
        @Size(max=500) String description,
        @Pattern(regexp="#[0-9a-fA-F]{6}") String subject_colour

    ) {}

    @PostMapping
    public ResponseEntity<?> addSubject(
        @Valid @RequestBody SubjectRequest request,
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        try {

            Long subjectId = jdbcTemplate.queryForObject(
                """
                INSERT INTO subjects
                (user_id, subject_name, exam_date, description, subject_colour)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id
                """,
                Long.class,
                userId,
                request.subject_name().trim(),
                request.exam_date(), request.description(), request.subject_colour()
            );

            return ResponseEntity.status(201).body(
                Map.of(
                    "message", "Subject added successfully",
                    "subject_id", subjectId
                )
            );

        } catch (DuplicateKeyException e) {

            return ResponseEntity.status(409).body(
                Map.of("detail", "Subject already exists")
            );
        }
    }

    @GetMapping
    public List<Map<String, Object>> getSubjects(
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        return jdbcTemplate.queryForList(
            """
            SELECT id, subject_name, TO_CHAR(exam_date,'YYYY-MM-DD') AS exam_date, created_at, description, subject_colour
            FROM subjects
            WHERE user_id = ?
            ORDER BY exam_date ASC
            """,
            userId
        );
    }

    @GetMapping("/{subjectId}")
    public ResponseEntity<?> getSubject(
        @PathVariable Long subjectId,
        Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        List<Map<String, Object>> subjects =
            jdbcTemplate.queryForList(
                """
                SELECT id, subject_name, TO_CHAR(exam_date,'YYYY-MM-DD') AS exam_date, created_at, description, subject_colour
                FROM subjects
                WHERE id = ? AND user_id = ?
                """,
                subjectId,
                userId
            );

        if (subjects.isEmpty()) {

            return ResponseEntity.status(404).body(
                Map.of("detail", "Subject not found")
            );
        }

        return ResponseEntity.ok(subjects.get(0));
    }


    @PutMapping("/{subjectId}")
    @Transactional
    public Map<String,Object> updateSubject(@PathVariable Long subjectId,
            @Valid @RequestBody SubjectRequest request, Authentication authentication) {
        Long userId = (Long) authentication.getPrincipal();
        String name = request.subject_name().trim();
        jdbcTemplate.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE", Long.class, userId);
        jdbcTemplate.queryForList("SELECT id FROM subjects WHERE user_id=? ORDER BY id FOR UPDATE", Long.class, userId);
        try {
            int count = jdbcTemplate.update("""
                    UPDATE subjects SET subject_name=?, exam_date=?,
                      description=COALESCE(?,description), subject_colour=COALESCE(?,subject_colour),
                      content_version=content_version + CASE WHEN subject_name<>? THEN 1 ELSE 0 END
                    WHERE id=? AND user_id=?
                    """, name, request.exam_date(), request.description(), request.subject_colour(),
                    name, subjectId, userId);
            if (count == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found");
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Subject already exists");
        }
        jdbcTemplate.update("""
                DELETE FROM study_tasks st USING study_days d, topics t
                WHERE st.study_day_id=d.id AND st.topic_id=t.id AND t.subject_id=?
                AND d.user_id=? AND d.study_date>=?
                AND NOT EXISTS (SELECT 1 FROM study_sessions ss WHERE ss.task_id=st.id)
                """, subjectId, userId, request.exam_date());
        scheduler.refreshReviews(userId);
        return Map.of("message", "Subject updated successfully");
    }

    @DeleteMapping("/{subjectId}")
    public Map<String,Object> deleteSubject(@PathVariable Long subjectId, Authentication authentication) {
        return files.delete((Long) authentication.getPrincipal(), subjectId, null);
    }
}
