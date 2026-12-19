
BEGIN;
SET LOCAL search_path TO public;
DO $$
BEGIN
    IF current_database() <> 'MemoryLoop' THEN
        RAISE EXCEPTION 'Select the MemoryLoop database first';
    END IF;
END $$;


CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    daily_study_minutes INTEGER
        CHECK (daily_study_minutes BETWEEN 1 AND 1440),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subjects (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    subject_name VARCHAR(150) NOT NULL,
    exam_date DATE NOT NULL,
    content_version INTEGER DEFAULT 1,
    topic_extraction_signature TEXT,
    description TEXT,
    subject_colour VARCHAR(7),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, subject_name)
);

CREATE TABLE IF NOT EXISTS study_materials (
    id BIGSERIAL PRIMARY KEY,
    subject_id BIGINT NOT NULL REFERENCES subjects(id)
        ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    extracted_text TEXT,
    extraction_status VARCHAR(20) DEFAULT 'PENDING'
        CHECK (extraction_status IN (
            'PENDING', 'EXTRACTED', 'FAILED'
        )),
    uploaded_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS topics (
    id BIGSERIAL PRIMARY KEY,
    subject_id BIGINT NOT NULL REFERENCES subjects(id)
        ON DELETE CASCADE,
    topic_name VARCHAR(255) NOT NULL,
    study_content TEXT,
    source_version INTEGER,
    content_source VARCHAR(20)
        CHECK (content_source IN (
            'UPLOADED', 'AI_GENERATED'
        )),
    is_confirmed BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    repetition_count INTEGER DEFAULT 0,
    review_interval INTEGER DEFAULT 0,
    ease_factor NUMERIC(4,2) DEFAULT 2.50,
    next_review_date DATE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (subject_id, topic_name)
);
CREATE TABLE IF NOT EXISTS assessments (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    subject_id BIGINT REFERENCES subjects(id)
        ON DELETE CASCADE,
    custom_subject_name VARCHAR(150),
    title VARCHAR(255) NOT NULL,
    assessment_type VARCHAR(20) NOT NULL
        CHECK (assessment_type IN ('QUIZ', 'MOCK_EXAM')),
    difficulty VARCHAR(20)
        CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
    duration_minutes INTEGER
        CHECK (duration_minutes > 0),
    negative_marks NUMERIC(6,2) DEFAULT 0
        CHECK (negative_marks >= 0),
    generation_settings JSONB,
    source_version INTEGER,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        subject_id IS NOT NULL
        OR custom_subject_name IS NOT NULL
    ),
    CHECK (
        assessment_type <> 'MOCK_EXAM'
        OR (
            subject_id IS NOT NULL
            AND duration_minutes IS NOT NULL
        )
    )
);

CREATE TABLE IF NOT EXISTS assessment_sections (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL REFERENCES assessments(id)
        ON DELETE CASCADE,
    section_name VARCHAR(100) NOT NULL,
    section_number INTEGER NOT NULL,
    question_type VARCHAR(20) NOT NULL
        CHECK (question_type IN (
            'MCQ', 'SHORT_ANSWER', 'LONG_ANSWER'
        )),
    question_count INTEGER NOT NULL
        CHECK (question_count > 0),
    marks_per_question NUMERIC(6,2) NOT NULL
        CHECK (marks_per_question > 0),
    UNIQUE (assessment_id, section_number)
);

CREATE TABLE IF NOT EXISTS questions (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL REFERENCES assessments(id)
        ON DELETE CASCADE,
    section_id BIGINT REFERENCES assessment_sections(id)
        ON DELETE CASCADE,
    topic_id BIGINT REFERENCES topics(id)
        ON DELETE SET NULL,
    question_number INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    question_type VARCHAR(20) NOT NULL
        CHECK (question_type IN (
            'MCQ', 'SHORT_ANSWER', 'LONG_ANSWER'
        )),
    options JSONB,
    correct_answer TEXT NOT NULL,
    explanation TEXT,
    marks NUMERIC(6,2) DEFAULT 1
        CHECK (marks > 0),
    UNIQUE (assessment_id, question_number)
);

CREATE TABLE IF NOT EXISTS assessment_attempts (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL REFERENCES assessments(id)
        ON DELETE CASCADE,
    total_marks_obtained NUMERIC(10,2),
    started_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    submission_received_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS attempt_answers (
    attempt_id BIGINT NOT NULL REFERENCES assessment_attempts(id)
        ON DELETE CASCADE,
    question_id BIGINT NOT NULL REFERENCES questions(id)
        ON DELETE CASCADE,
    student_answer TEXT,
    is_correct BOOLEAN,
    marks_obtained NUMERIC(6,2),
    evaluation_feedback TEXT,
    PRIMARY KEY (attempt_id, question_id)
);
CREATE TABLE IF NOT EXISTS study_days (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    study_date DATE NOT NULL,
    available_minutes INTEGER NOT NULL
        CHECK (available_minutes BETWEEN 1 AND 1440),
    UNIQUE (user_id, study_date)
);

CREATE TABLE IF NOT EXISTS study_tasks (
    id BIGSERIAL PRIMARY KEY,
    study_day_id BIGINT NOT NULL REFERENCES study_days(id)
        ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id)
        ON DELETE CASCADE,
    task_type VARCHAR(20) NOT NULL
        CHECK (task_type IN (
            'FIRST_STUDY', 'REVISION',
            'QUIZ', 'FLASHCARD'
        )),
    planned_minutes INTEGER NOT NULL
        CHECK (planned_minutes > 0),
    UNIQUE (study_day_id, topic_id, task_type)
);

CREATE TABLE IF NOT EXISTS study_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id)
        ON DELETE CASCADE,
    task_id BIGINT UNIQUE REFERENCES study_tasks(id)
        ON DELETE SET NULL,
    activity_type VARCHAR(20) NOT NULL
        CHECK (activity_type IN (
            'STUDY', 'REVISION', 'QUIZ',
            'FLASHCARD', 'MOCK_EXAM'
        )),
    actual_minutes INTEGER
        CHECK (actual_minutes BETWEEN 0 AND 1440),
    completion_status VARCHAR(20) DEFAULT 'COMPLETED'
        CHECK (completion_status IN (
            'COMPLETED', 'PARTIAL', 'PENDING'
        )),
    understanding_level VARCHAR(20)
        CHECK (understanding_level IN (
            'LOW', 'MEDIUM', 'HIGH'
        )),
    studied_on DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS revision_notes (
    id BIGSERIAL PRIMARY KEY,
    topic_id BIGINT NOT NULL REFERENCES topics(id)
        ON DELETE CASCADE,
    detail_level VARCHAR(20) NOT NULL
        CHECK (detail_level IN (
            'QUICK', 'DETAILED', 'EXAM'
        )),
    included_sections JSONB,
    notes_content TEXT NOT NULL,
    source_version INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS flashcard_decks (
    id BIGSERIAL PRIMARY KEY,
    subject_id BIGINT NOT NULL REFERENCES subjects(id)
        ON DELETE CASCADE,
    deck_name VARCHAR(255) NOT NULL,
    generation_settings JSONB,
    source_version INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS flashcards (
    id BIGSERIAL PRIMARY KEY,
    deck_id BIGINT NOT NULL REFERENCES flashcard_decks(id)
        ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES topics(id)
        ON DELETE CASCADE,
    card_type VARCHAR(50),
    question TEXT NOT NULL,
    answer TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS flashcard_reviews (
    id BIGSERIAL PRIMARY KEY,
    flashcard_id BIGINT NOT NULL REFERENCES flashcards(id)
        ON DELETE CASCADE,
    remembered BOOLEAN NOT NULL,
    reviewed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ai_reviews (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    review_type VARCHAR(20) NOT NULL
        CHECK (review_type IN (
            'PERFORMANCE', 'PROGRESS'
        )),
    statistics_snapshot JSONB NOT NULL,
    review_content TEXT NOT NULL,
    generated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, review_type)
);

-- Add the five columns if missing in an existing installation.
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS topic_extraction_signature TEXT;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS source_version INTEGER;
ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS submission_received_at TIMESTAMPTZ;
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS subject_colour VARCHAR(7);

COMMIT;

-- Verify the column names and types. Expect five OK rows and no other rows.
WITH expected(tbl, col, expected_type) AS (
    VALUES
        ('subjects', 'description', 'text'),
        ('subjects', 'subject_colour', 'varchar'),
        ('ai_reviews', 'generated_at', 'timestamptz'),
        ('ai_reviews', 'id', 'int8'),
        ('ai_reviews', 'review_content', 'text'),
        ('ai_reviews', 'review_type', 'varchar'),
        ('ai_reviews', 'statistics_snapshot', 'jsonb'),
        ('ai_reviews', 'user_id', 'int8'),
        ('assessment_attempts', 'assessment_id', 'int8'),
        ('assessment_attempts', 'id', 'int8'),
        ('assessment_attempts', 'started_at', 'timestamptz'),
        ('assessment_attempts', 'submission_received_at', 'timestamptz'),
        ('assessment_attempts', 'submitted_at', 'timestamptz'),
        ('assessment_attempts', 'total_marks_obtained', 'numeric'),
        ('assessment_sections', 'assessment_id', 'int8'),
        ('assessment_sections', 'id', 'int8'),
        ('assessment_sections', 'marks_per_question', 'numeric'),
        ('assessment_sections', 'question_count', 'int4'),
        ('assessment_sections', 'question_type', 'varchar'),
        ('assessment_sections', 'section_name', 'varchar'),
        ('assessment_sections', 'section_number', 'int4'),
        ('assessments', 'assessment_type', 'varchar'),
        ('assessments', 'created_at', 'timestamptz'),
        ('assessments', 'custom_subject_name', 'varchar'),
        ('assessments', 'difficulty', 'varchar'),
        ('assessments', 'duration_minutes', 'int4'),
        ('assessments', 'generation_settings', 'jsonb'),
        ('assessments', 'id', 'int8'),
        ('assessments', 'negative_marks', 'numeric'),
        ('assessments', 'source_version', 'int4'),
        ('assessments', 'subject_id', 'int8'),
        ('assessments', 'title', 'varchar'),
        ('assessments', 'user_id', 'int8'),
        ('attempt_answers', 'attempt_id', 'int8'),
        ('attempt_answers', 'evaluation_feedback', 'text'),
        ('attempt_answers', 'is_correct', 'bool'),
        ('attempt_answers', 'marks_obtained', 'numeric'),
        ('attempt_answers', 'question_id', 'int8'),
        ('attempt_answers', 'student_answer', 'text'),
        ('flashcard_decks', 'created_at', 'timestamptz'),
        ('flashcard_decks', 'deck_name', 'varchar'),
        ('flashcard_decks', 'generation_settings', 'jsonb'),
        ('flashcard_decks', 'id', 'int8'),
        ('flashcard_decks', 'source_version', 'int4'),
        ('flashcard_decks', 'subject_id', 'int8'),
        ('flashcard_reviews', 'flashcard_id', 'int8'),
        ('flashcard_reviews', 'id', 'int8'),
        ('flashcard_reviews', 'remembered', 'bool'),
        ('flashcard_reviews', 'reviewed_at', 'timestamptz'),
        ('flashcards', 'answer', 'text'),
        ('flashcards', 'card_type', 'varchar'),
        ('flashcards', 'deck_id', 'int8'),
        ('flashcards', 'id', 'int8'),
        ('flashcards', 'question', 'text'),
        ('flashcards', 'topic_id', 'int8'),
        ('questions', 'assessment_id', 'int8'),
        ('questions', 'correct_answer', 'text'),
        ('questions', 'explanation', 'text'),
        ('questions', 'id', 'int8'),
        ('questions', 'marks', 'numeric'),
        ('questions', 'options', 'jsonb'),
        ('questions', 'question_number', 'int4'),
        ('questions', 'question_text', 'text'),
        ('questions', 'question_type', 'varchar'),
        ('questions', 'section_id', 'int8'),
        ('questions', 'topic_id', 'int8'),
        ('revision_notes', 'created_at', 'timestamptz'),
        ('revision_notes', 'detail_level', 'varchar'),
        ('revision_notes', 'id', 'int8'),
        ('revision_notes', 'included_sections', 'jsonb'),
        ('revision_notes', 'notes_content', 'text'),
        ('revision_notes', 'source_version', 'int4'),
        ('revision_notes', 'topic_id', 'int8'),
        ('study_days', 'available_minutes', 'int4'),
        ('study_days', 'id', 'int8'),
        ('study_days', 'study_date', 'date'),
        ('study_days', 'user_id', 'int8'),
        ('study_materials', 'extracted_text', 'text'),
        ('study_materials', 'extraction_status', 'varchar'),
        ('study_materials', 'file_name', 'varchar'),
        ('study_materials', 'file_path', 'text'),
        ('study_materials', 'id', 'int8'),
        ('study_materials', 'subject_id', 'int8'),
        ('study_materials', 'uploaded_at', 'timestamptz'),
        ('study_sessions', 'activity_type', 'varchar'),
        ('study_sessions', 'actual_minutes', 'int4'),
        ('study_sessions', 'completion_status', 'varchar'),
        ('study_sessions', 'created_at', 'timestamptz'),
        ('study_sessions', 'id', 'int8'),
        ('study_sessions', 'studied_on', 'date'),
        ('study_sessions', 'task_id', 'int8'),
        ('study_sessions', 'topic_id', 'int8'),
        ('study_sessions', 'understanding_level', 'varchar'),
        ('study_sessions', 'user_id', 'int8'),
        ('study_tasks', 'id', 'int8'),
        ('study_tasks', 'planned_minutes', 'int4'),
        ('study_tasks', 'study_day_id', 'int8'),
        ('study_tasks', 'task_type', 'varchar'),
        ('study_tasks', 'topic_id', 'int8'),
        ('subjects', 'content_version', 'int4'),
        ('subjects', 'created_at', 'timestamptz'),
        ('subjects', 'exam_date', 'date'),
        ('subjects', 'id', 'int8'),
        ('subjects', 'subject_name', 'varchar'),
        ('subjects', 'topic_extraction_signature', 'text'),
        ('subjects', 'user_id', 'int8'),
        ('topics', 'content_source', 'varchar'),
        ('topics', 'created_at', 'timestamptz'),
        ('topics', 'ease_factor', 'numeric'),
        ('topics', 'id', 'int8'),
        ('topics', 'is_active', 'bool'),
        ('topics', 'is_confirmed', 'bool'),
        ('topics', 'next_review_date', 'date'),
        ('topics', 'repetition_count', 'int4'),
        ('topics', 'review_interval', 'int4'),
        ('topics', 'source_version', 'int4'),
        ('topics', 'study_content', 'text'),
        ('topics', 'subject_id', 'int8'),
        ('topics', 'topic_name', 'varchar'),
        ('users', 'created_at', 'timestamptz'),
        ('users', 'daily_study_minutes', 'int4'),
        ('users', 'email', 'varchar'),
        ('users', 'full_name', 'varchar'),
        ('users', 'id', 'int8'),
        ('users', 'password_hash', 'text')
)
SELECT current_database() AS database_name,
       e.tbl AS table_name, e.col AS column_name,
       e.expected_type, CAST(c.udt_name AS text) AS actual_type,
       CASE WHEN c.column_name IS NULL THEN 'MISSING OR NOT VISIBLE'
            WHEN CAST(c.udt_name AS text) <> e.expected_type THEN 'CHECK TYPE'
            ELSE 'OK' END AS result
FROM expected e
LEFT JOIN information_schema.columns c
       ON c.table_schema = 'public'
      AND c.table_name = e.tbl AND c.column_name = e.col
WHERE (e.tbl = 'subjects' AND e.col IN ('description','subject_colour'))
   OR c.column_name IS NULL
   OR CAST(c.udt_name AS text) <> e.expected_type
   OR (e.tbl = 'subjects' AND e.col = 'topic_extraction_signature')
   OR (e.tbl = 'topics' AND e.col = 'source_version')
   OR (e.tbl = 'assessment_attempts' AND e.col = 'submission_received_at')
ORDER BY e.tbl, e.col;
