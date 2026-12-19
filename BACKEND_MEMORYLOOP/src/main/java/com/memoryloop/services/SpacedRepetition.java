package com.memoryloop.service;

import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.ArrayList;
import java.util.LinkedHashMap;

@Service
public class SpacedRepetition {

    private final JdbcTemplate jdbcTemplate;

    private static final String STUDY_ZONE = "Asia/Kolkata";

    public SpacedRepetition(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private record ReviewState(
        int repetitions,
        int interval,
        double easeFactor,
        LocalDate nextReviewDate
    ) {}

    private int getQuality(double score) {

        if (score >= 90) return 5;
        if (score >= 75) return 4;
        if (score >= 60) return 3;
        if (score >= 40) return 2;
        if (score > 0) return 1;

        return 0;
    }

    private ReviewState calculateReview(
        ReviewState previous,
        double score,
        LocalDate reviewDate,
        LocalDate examDate
    ) {

        int quality = getQuality(score);

        int repetitions;
        int interval;

        double easeFactor =
            previous.easeFactor() + (
                0.1 - (5 - quality) *
                (0.08 + (5 - quality) * 0.02)
            );

        easeFactor = Math.max(
            1.3, Math.min(4.0, easeFactor)
        );

        easeFactor =
            Math.round(easeFactor * 100.0) / 100.0;

        if (quality < 3) {

            repetitions = 0;
            interval = 1;

        } else {

            repetitions = previous.repetitions() + 1;

            if (repetitions == 1) {

                interval = 1;

            } else if (repetitions == 2) {

                interval = 6;

            } else {

                interval = (int) Math.round(
                    previous.interval() *
                    previous.easeFactor()
                );
            }
        }

        interval = Math.max(
            1, Math.min(365, interval)
        );

        LocalDate lastRevisionDay =
            examDate.minusDays(1);

        LocalDate nextReviewDate = null;

        if (reviewDate.isBefore(lastRevisionDay)) {

            nextReviewDate =
                reviewDate.plusDays(interval);

            if (nextReviewDate.isAfter(lastRevisionDay)) {

                nextReviewDate = lastRevisionDay;
            }
        }

        return new ReviewState(
            repetitions,
            interval,
            easeFactor,
            nextReviewDate
        );
    }

    @Transactional
    public List<Map<String, Object>> refreshReviews(
        Long userId
    ) {

        jdbcTemplate.queryForList(
            """
            SELECT id
            FROM subjects
            WHERE user_id = ?
            ORDER BY id
            FOR UPDATE
            """,
            Long.class,
            userId
        );

        List<Map<String, Object>> topics =
            jdbcTemplate.queryForList(
                """
                SELECT t.id,
                       t.topic_name,
                       s.id AS subject_id,
                       s.subject_name,
                       TO_CHAR(
                           s.exam_date, 'YYYY-MM-DD'
                       ) AS exam_date

                FROM topics t
                JOIN subjects s ON t.subject_id = s.id

                WHERE s.user_id = ?
                AND t.is_active = TRUE
                AND t.is_confirmed = TRUE

                AND NOT EXISTS (
                    SELECT 1
                    FROM topics other
                    WHERE other.subject_id = s.id
                    AND other.is_active = TRUE
                    AND other.is_confirmed = FALSE
                )

                ORDER BY s.exam_date, t.id
                """,
                userId
            );

        List<Map<String, Object>> scores =
            jdbcTemplate.queryForList(
                """
                SELECT q.topic_id,

                       TO_CHAR(
                           aa.submitted_at AT TIME ZONE ?,
                           'YYYY-MM-DD'
                       ) AS review_date,

                       100.0 *
                       SUM(ans.marks_obtained) /
                       NULLIF(SUM(q.marks), 0)
                       AS score_percentage

                FROM assessment_attempts aa

                JOIN assessments a
                ON aa.assessment_id = a.id

                JOIN attempt_answers ans
                ON aa.id = ans.attempt_id

                JOIN questions q
                ON ans.question_id = q.id
                AND q.assessment_id = a.id

                JOIN topics t
                ON q.topic_id = t.id
                AND t.subject_id = a.subject_id

                JOIN subjects s
                ON t.subject_id = s.id
                AND s.user_id = a.user_id

                WHERE a.user_id = ?
                AND a.assessment_type = 'QUIZ'
                AND aa.submitted_at IS NOT NULL
                AND t.is_active = TRUE
                AND t.is_confirmed = TRUE

                GROUP BY q.topic_id,
                         aa.id,
                         aa.submitted_at

                HAVING SUM(q.marks) > 0

                ORDER BY aa.submitted_at, aa.id
                """,
                STUDY_ZONE,
                userId
            );

        Map<Long, Map<LocalDate, Double>> history =
            new LinkedHashMap<>();

        for (Map<String, Object> row : scores) {

            Long topicId =
                ((Number) row.get("topic_id")).longValue();

            LocalDate reviewDate = LocalDate.parse(
                (String) row.get("review_date")
            );

            double score =
                ((Number) row.get("score_percentage"))
                    .doubleValue();

            history.computeIfAbsent(
                topicId,
                id -> new LinkedHashMap<>()
            ).put(reviewDate, score);
        }

        List<Map<String, Object>> results =
            new ArrayList<>();

        LocalDate today =
            LocalDate.now(ZoneId.of(STUDY_ZONE));

        for (Map<String, Object> topic : topics) {

            Long topicId =
                ((Number) topic.get("id")).longValue();

            Long subjectId =
                ((Number) topic.get("subject_id"))
                    .longValue();

            LocalDate examDate = LocalDate.parse(
                (String) topic.get("exam_date")
            );

            ReviewState state =
                new ReviewState(0, 0, 2.50, null);

            Double latestScore = null;

            Map<LocalDate, Double> topicHistory =
                history.getOrDefault(topicId, Map.of());

            for (Map.Entry<LocalDate, Double> entry :
                topicHistory.entrySet()) {

                latestScore = entry.getValue();

                state = calculateReview(
                    state,
                    latestScore,
                    entry.getKey(),
                    examDate
                );
            }

            LocalDate nextReviewDate =
                state.nextReviewDate();

            if (!examDate.isAfter(today)) {

                nextReviewDate = null;
            }

            jdbcTemplate.update(
                """
                UPDATE topics

                SET repetition_count = ?,
                    review_interval = ?,
                    ease_factor = ?,
                    next_review_date = ?

                WHERE id = ?
                AND subject_id = ?
                """,
                state.repetitions(),
                state.interval(),
                state.easeFactor(),
                nextReviewDate,
                topicId,
                subjectId
            );

            String reviewStatus;

            if (!examDate.isAfter(today)) {

                reviewStatus = "EXAM_DATE_REACHED";

            } else if (latestScore == null) {

                reviewStatus = "UNTESTED";

            } else if (nextReviewDate == null) {

                reviewStatus = "NO_FUTURE_REVIEW";

            } else if (!nextReviewDate.isAfter(today)) {

                reviewStatus = "DUE";

            } else {

                reviewStatus = "UPCOMING";
            }

            Map<String, Object> result =
                new LinkedHashMap<>(topic);

            result.put("latest_score", latestScore);
            result.put("repetition_count", state.repetitions());
            result.put("review_interval", state.interval());
            result.put("ease_factor", state.easeFactor());

            result.put(
                "next_review_date",
                nextReviewDate == null
                    ? null
                    : nextReviewDate.toString()
            );

            result.put("review_status", reviewStatus);

            results.add(result);
        }

        return results;
    }
}