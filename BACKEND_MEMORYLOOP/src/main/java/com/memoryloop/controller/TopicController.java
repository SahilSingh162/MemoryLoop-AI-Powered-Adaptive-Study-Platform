package com.memoryloop.controller;

import com.memoryloop.service.AIService;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Locale;

@RestController
@RequestMapping("/subjects/{subjectId}/topics")
public class TopicController {

    private final JdbcTemplate jdbcTemplate;
    private final AIService aiService;
    private final TransactionTemplate transaction;

    public TopicController(
        JdbcTemplate jdbcTemplate,
        AIService aiService,
        PlatformTransactionManager transactionManager
    ) {

        this.jdbcTemplate = jdbcTemplate;
        this.aiService = aiService;

        this.transaction =
            new TransactionTemplate(transactionManager);
    }

    public record TopicRequest(

        @NotBlank
        @Size(max = 255)
        String topic_name

    ) {}

    private Map<String, Object> getSubject(
        Long subjectId,
        Long userId,
        boolean lock
    ) {

        String sql = """
            SELECT subject_name,
                   topic_extraction_signature,
                   content_version
            FROM subjects
            WHERE id = ? AND user_id = ?
            """;

        if (lock) {
            sql += " FOR UPDATE";
        }

        List<Map<String, Object>> subjects =
            jdbcTemplate.queryForList(
                sql,
                subjectId,
                userId
            );

        if (subjects.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Subject not found"
            );
        }

        return subjects.get(0);
    }

    private List<Map<String, Object>> getMaterials(
        Long subjectId,
        Long userId
    ) {

        return jdbcTemplate.queryForList(
            """
            SELECT m.id, m.extracted_text
            FROM study_materials m
            JOIN subjects s ON m.subject_id = s.id
            WHERE m.subject_id = ?
            AND s.user_id = ?
            AND m.extraction_status = 'EXTRACTED'
            ORDER BY m.id
            """,
            subjectId,
            userId
        );
    }

    private String createSignature(
        String subjectName,
        List<Map<String, Object>> materials
    ) {

        StringBuilder signature =
            new StringBuilder(subjectName);

        for (Map<String, Object> material : materials) {

            signature.append("|")
                .append(material.get("id"));
        }

        return signature.toString();
    }

    private List<Map<String, Object>> getSavedTopics(
        Long subjectId,
        Long userId
    ) {

        return jdbcTemplate.queryForList(
            """
            SELECT t.id,
                   t.topic_name,
                   t.is_confirmed,
                   t.content_source
            FROM topics t
            JOIN subjects s ON t.subject_id = s.id
            WHERE t.subject_id = ?
            AND s.user_id = ?
            AND t.is_active = TRUE
            ORDER BY t.id
            """,
            subjectId,
            userId
        );
    }

    private Map<String, Object> getConfirmedTopic(
        Long subjectId,
        Long topicId,
        Long userId
    ) {

        List<Map<String, Object>> topics =
            jdbcTemplate.queryForList(
                """
                SELECT t.id,
                       t.topic_name,
                       t.is_confirmed,
                       t.study_content,
                       t.content_source,
                       t.source_version,

                       NOT EXISTS (
                           SELECT 1 FROM topics other
                           WHERE other.subject_id = s.id
                           AND other.is_active = TRUE
                           AND other.is_confirmed = FALSE
                       ) AS syllabus_confirmed

                FROM topics t
                JOIN subjects s ON t.subject_id = s.id

                WHERE t.id = ?
                AND t.subject_id = ?
                AND s.user_id = ?
                AND t.is_active = TRUE
                """,
                topicId,
                subjectId,
                userId
            );

        if (topics.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Topic not found"
            );
        }

        Map<String, Object> topic = topics.get(0);

        if (!Boolean.TRUE.equals(topic.get("is_confirmed"))
            || !Boolean.TRUE.equals(
                topic.get("syllabus_confirmed")
            )) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Confirm the syllabus before generating study content"
            );
        }

        return topic;
    }

    private boolean hasCurrentContent(
        Map<String, Object> topic,
        Integer version
    ) {

        Object content = topic.get("study_content");

        return content instanceof String text
            && !text.isBlank()
            && version.equals(topic.get("source_version"));
    }

    @PostMapping("/extract")
    public Map<String, Object> extractTopics(
        @PathVariable Long subjectId,
        Authentication authentication
    ) {

        Long userId =
            (Long) authentication.getPrincipal();

        Map<String, Object> subject =
            getSubject(subjectId, userId, false);

        String subjectName =
            (String) subject.get("subject_name");

        List<Map<String, Object>> materials =
            getMaterials(subjectId, userId);

        if (materials.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Upload study materials first"
            );
        }

        String signature =
            createSignature(subjectName, materials);

        if (signature.equals(
            subject.get("topic_extraction_signature")
        ) && !getSavedTopics(subjectId,userId).isEmpty()) {

            return Map.of(
                "message", "Using previously extracted topics",
                "reused", true,
                "topics", getSavedTopics(subjectId, userId)
            );
        }

        StringBuilder studyText = new StringBuilder();

        for (Map<String, Object> material : materials) {

            String text =
                (String) material.get("extracted_text");

            if (text != null) {

                studyText.append(text)
                    .append("\n\n");
            }
        }

        if (studyText.toString().isBlank()) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "No readable study material found"
            );
        }

        if (studyText.length() > 10000000) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Combined study material exceeds 10 million characters"
            );
        }

        int chunkSize = 1000000;

        String fullText = studyText.toString();

        Map<String, String> uniqueTopics =
            new LinkedHashMap<>();

        int start = 0;

        while (start < fullText.length()) {

            int end = Math.min(
                start + chunkSize,
                fullText.length()
            );

            if (end < fullText.length()) {

                int boundary =
                    fullText.lastIndexOf("\n", end - 1);

                if (boundary > start + chunkSize / 2) {

                    end = boundary + 1;
                }

                if (Character.isHighSurrogate(
                    fullText.charAt(end - 1)
                )) {

                    end--;
                }
            }

            String chunk =
                fullText.substring(start, end);

            if (!chunk.isBlank()) {

                List<String> chunkTopics =
                    aiService.extractTopics(
                        subjectName,
                        chunk
                    );

                for (String topic : chunkTopics) {

                    uniqueTopics.putIfAbsent(
                        topic.trim().toLowerCase(Locale.ROOT),
                        topic.trim()
                    );
                }
            }

            start = end;
        }

        List<String> generatedTopics =
            new ArrayList<>(uniqueTopics.values());

        return transaction.execute(status -> {

            Map<String, Object> currentSubject =
                getSubject(subjectId, userId, true);

            String currentSignature = createSignature(
                (String) currentSubject.get("subject_name"),
                getMaterials(subjectId, userId)
            );

            if (!signature.equals(currentSignature)) {

                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Study materials changed. Extract topics again."
                );
            }

            if (signature.equals(
                currentSubject.get("topic_extraction_signature")
            ) && !getSavedTopics(subjectId,userId).isEmpty()) {

                return Map.of(
                    "message", "Using previously extracted topics",
                    "reused", true,
                    "topics", getSavedTopics(subjectId, userId)
                );
            }

            if (generatedTopics.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "No topics found. Try again or enter topics manually.");
            }
            int inserted = 0;

            for (String topic : generatedTopics) {

                inserted += jdbcTemplate.update(
                    """
                    INSERT INTO topics
                    (subject_id, topic_name, is_confirmed)
                    SELECT ?, ?, FALSE
                    WHERE NOT EXISTS (
                        SELECT 1 FROM topics
                        WHERE subject_id = ?
                        AND LOWER(topic_name) = LOWER(?)
                    )
                    ON CONFLICT (subject_id, topic_name)
                    DO NOTHING
                    """,
                    subjectId,
                    topic,
                    subjectId,
                    topic
                );
            }

            if (getSavedTopics(subjectId,userId).isEmpty()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only removed topics matched. Re-enter a topic name to restore it.");
            }
            jdbcTemplate.update(
                """
                UPDATE subjects
                SET topic_extraction_signature = ?
                WHERE id = ? AND user_id = ?
                """,
                signature,
                subjectId,
                userId
            );

            return Map.of(
                "message", "Topics extracted successfully",
                "reused", false,
                "new_topics", inserted,
                "topics", getSavedTopics(subjectId, userId)
            );
        });
    }

    @GetMapping
    public List<Map<String, Object>> getTopics(
        @PathVariable Long subjectId,
        Authentication authentication
    ) {

        Long userId =
            (Long) authentication.getPrincipal();

        getSubject(subjectId, userId, false);

        return getSavedTopics(subjectId, userId);
    }


    private void retire(Long subject, Long id) {
        int changed = jdbcTemplate.update("""
                UPDATE topics SET is_active=FALSE, is_confirmed=FALSE
                WHERE subject_id=? AND id=? AND is_active
                """, subject, id);
        if (changed == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Topic not found");
        jdbcTemplate.update("""
                DELETE FROM study_tasks st WHERE st.topic_id=?
                AND NOT EXISTS (SELECT 1 FROM study_sessions ss WHERE ss.task_id=st.id)
                """, id);
    }

    private Long addOrRestore(Long subject, String name) {
        var matches = jdbcTemplate.queryForList("""
                SELECT id, is_active FROM topics WHERE subject_id=? AND LOWER(topic_name)=LOWER(?)
                ORDER BY is_active DESC, id LIMIT 1
                """, subject, name);
        if (matches.isEmpty()) {
            return jdbcTemplate.queryForObject("""
                    INSERT INTO topics(subject_id,topic_name,is_confirmed)
                    VALUES (?,?,FALSE) RETURNING id
                    """, Long.class, subject, name);
        }
        if (Boolean.TRUE.equals(matches.get(0).get("is_active"))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Topic already exists");
        }
        Long id = (Long) matches.get(0).get("id");
        jdbcTemplate.update("UPDATE topics SET is_active=TRUE, is_confirmed=FALSE WHERE id=?", id);
        return id;
    }

    @PostMapping
    public ResponseEntity<?> addTopic(@PathVariable Long subjectId,
            @Valid @RequestBody TopicRequest request, Authentication auth) {
        return transaction.execute(status -> {
            getSubject(subjectId, (Long) auth.getPrincipal(), true);
            Long id = addOrRestore(subjectId, request.topic_name().trim());
            return ResponseEntity.status(201).body(Map.of("message","Topic added or restored","topic_id",id));
        });
    }

    @PutMapping("/{topicId}")
    public Map<String,Object> updateTopic(@PathVariable Long subjectId, @PathVariable Long topicId,
            @Valid @RequestBody TopicRequest request, Authentication auth) {
        return transaction.execute(status -> {
            Long user = (Long) auth.getPrincipal();
            getSubject(subjectId, user, true);
            String name = request.topic_name().trim();
            Long id = topicId;
            int cosmetic = jdbcTemplate.update("""
                    UPDATE topics SET topic_name=? WHERE subject_id=? AND id=?
                    AND is_active AND LOWER(topic_name)=LOWER(?)
                    """, name, subjectId, id, name);
            if (cosmetic == 0) {
                retire(subjectId, topicId);
                id = addOrRestore(subjectId, name);
            }
            return Map.of("message", "Topic updated successfully", "topic_id",id);
        });
    }

    @DeleteMapping("/{topicId}")
    public Map<String,Object> deleteTopic(@PathVariable Long subjectId, @PathVariable Long topicId,
            Authentication auth) {
        return transaction.execute(status -> {
            getSubject(subjectId, (Long) auth.getPrincipal(), true);
            retire(subjectId, topicId);
            return Map.of("message", "Topic removed successfully");
        });
    }

    public record TopicSnapshot(Long id, String topic_name, Boolean is_confirmed) {}

    public record TopicList(@jakarta.validation.constraints.NotNull List<TopicSnapshot> original_topics,
            @jakarta.validation.constraints.NotEmpty List<@NotBlank @Size(max=255) String> names) {}

    // Compare against the list the student actually reviewed before changing any records.
    @PutMapping
    public Map<String,Object> saveList(@PathVariable Long subjectId,
            @Valid @RequestBody TopicList request, Authentication auth) {
        Long user = (Long) auth.getPrincipal();
        return transaction.execute(status -> {
            getSubject(subjectId, user, true);
            var old = getSavedTopics(subjectId, user);
            var snapshot = old.stream().map(row -> new TopicSnapshot(
                    (Long) row.get("id"), (String) row.get("topic_name"),
                    (Boolean) row.get("is_confirmed"))).toList();
            if (!snapshot.equals(request.original_topics())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The topic list changed. Reopen this subject and review it.");
            }
            Map<String,String> names = new LinkedHashMap<>();
            for (String input : request.names()) {
                String name = input.trim();
                if (names.put(name.toLowerCase(Locale.ROOT), name) != null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Remove duplicate topics");
                }
            }
            for (var row : old) {
                String oldName = (String) row.get("topic_name");
                Long id = (Long) row.get("id");
                String name = names.remove(oldName.toLowerCase(Locale.ROOT));
                if (name == null) retire(subjectId,id);
                else if (!name.equals(oldName)) {
                    jdbcTemplate.update("UPDATE topics SET topic_name=? WHERE id=?", name,id);
                }
            }
            for (String name : names.values()) addOrRestore(subjectId,name);
            jdbcTemplate.update("UPDATE topics SET is_confirmed=TRUE WHERE subject_id=? AND is_active", subjectId);
            return Map.of("message","Syllabus confirmed successfully","topics",getSavedTopics(subjectId,user));
        });
    }

    @PostMapping("/confirm")
    public ResponseEntity<?> confirmTopics(
        @PathVariable Long subjectId,
        Authentication authentication
    ) {

        Long userId =
            (Long) authentication.getPrincipal();

        return transaction.execute(status -> {

            getSubject(subjectId, userId, true);

            List<Map<String, Object>> topics =
                getSavedTopics(subjectId, userId);

            if (topics.isEmpty()) {

                return ResponseEntity.badRequest().body(
                    Map.of(
                        "detail",
                        "Add at least one topic before confirmation"
                    )
                );
            }

            int confirmed = jdbcTemplate.update(
                """
                UPDATE topics
                SET is_confirmed = TRUE
                WHERE subject_id = ?
                AND is_active = TRUE
                AND is_confirmed = FALSE
                """,
                subjectId
            );



            return ResponseEntity.ok(
                Map.of(
                    "message", "Syllabus confirmed successfully",
                    "total_topics", topics.size(),
                    "newly_confirmed", confirmed
                )
            );
        });
    }

    @PostMapping("/{topicId}/content/generate")
    public Map<String, Object> generateContent(
        @PathVariable Long subjectId,
        @PathVariable Long topicId,
        Authentication authentication
    ) {

        Long userId =
            (Long) authentication.getPrincipal();

        Map<String, Object> subject =
            getSubject(subjectId, userId, false);

        Map<String, Object> topic =
            getConfirmedTopic(
                subjectId,
                topicId,
                userId
            );

        Integer version =
            ((Number) subject.get("content_version"))
                .intValue();

        if (hasCurrentContent(topic, version)) {

            return Map.of(
                "message", "Using saved study content",
                "reused", true,
                "topic", topic
            );
        }

        String subjectName =
            (String) subject.get("subject_name");

        String topicName =
            (String) topic.get("topic_name");

        List<Map<String, Object>> materials =
            getMaterials(subjectId, userId);

        StringBuilder studyText = new StringBuilder();

        for (Map<String, Object> material : materials) {

            String text =
                (String) material.get("extracted_text");

            if (text != null) {

                studyText.append(text)
                    .append("\n\n");
            }
        }

        if (!materials.isEmpty()
            && studyText.toString().isBlank()) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "No readable study material found"
            );
        }

        if (studyText.length() > 10000000) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Combined study material exceeds 10 million characters"
            );
        }

        String contentSource =
            materials.isEmpty()
                ? "AI_GENERATED"
                : "UPLOADED";

        String generatedContent =
            aiService.generateStudyContent(
                subjectName,
                topicName,
                studyText.toString()
            );

        return transaction.execute(status -> {

            Map<String, Object> currentSubject =
                getSubject(subjectId, userId, true);

            Integer currentVersion =
                ((Number) currentSubject.get(
                    "content_version"
                )).intValue();

            if (!version.equals(currentVersion)) {

                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Study material or syllabus changed. Generate again."
                );
            }

            Map<String, Object> currentTopic =
                getConfirmedTopic(
                    subjectId,
                    topicId,
                    userId
                );

            if (hasCurrentContent(currentTopic, version)) {

                return Map.of(
                    "message", "Using saved study content",
                    "reused", true,
                    "topic", currentTopic
                );
            }

            jdbcTemplate.update(
                """
                UPDATE topics
                SET study_content = ?,
                    content_source = ?,
                    source_version = ?
                WHERE id = ?
                AND subject_id = ?
                """,
                generatedContent,
                contentSource,
                version,
                topicId,
                subjectId
            );

            return Map.of(
                "message", "Study content generated successfully",
                "reused", false,
                "topic", getConfirmedTopic(
                    subjectId,
                    topicId,
                    userId
                )
            );
        });
    }

    @GetMapping("/{topicId}/content")
    public Map<String, Object> getStudyContent(
        @PathVariable Long subjectId,
        @PathVariable Long topicId,
        Authentication authentication
    ) {

        Long userId =
            (Long) authentication.getPrincipal();

        Map<String, Object> subject =
            getSubject(subjectId, userId, false);

        Map<String, Object> topic =
            getConfirmedTopic(
                subjectId,
                topicId,
                userId
            );

        Integer version =
            ((Number) subject.get("content_version"))
                .intValue();

        if (!hasCurrentContent(topic, version)) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Generate or update study content first"
            );
        }

        return topic;
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<?> handleError(
        ResponseStatusException error
    ) {

        return ResponseEntity
            .status(error.getStatusCode())
            .body(
                Map.of(
                    "detail",
                    error.getReason() != null
                        ? error.getReason()
                        : "Request failed"
                )
            );
    }
}