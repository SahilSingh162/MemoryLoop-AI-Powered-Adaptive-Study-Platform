# MemoryLoop — AI-Powered Adaptive Study Platform

MemoryLoop is a full-stack educational application that helps students organize their syllabus, turn course material into learning resources, plan their study time, and prepare for examinations.

Instead of treating every topic equally, MemoryLoop adapts revision dates to a student's quiz performance using an exam-aware, simplified SM-2 spaced-repetition algorithm implemented in Java. Google Gemini generates learning content and written feedback, while Spring Boot manages the study logic, calculations and stored progress.

The project is designed as a college-level application with a readable REST API, a React interface and a PostgreSQL database.

## Table of Contents

- [Problem statement](#problem-statement)
- [Core features](#core-features)
- [How MemoryLoop works](#how-memoryloop-works)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Adaptive study scheduling](#adaptive-study-scheduling)
- [Performance and progress calculation](#performance-and-progress-calculation)
- [AI integration](#ai-integration)
- [Database design](#database-design)
- [Project structure](#project-structure)
- [Run with Docker](#run-with-docker)
- [Run locally without Docker](#run-locally-without-docker)
- [REST API reference](#rest-api-reference)
- [Security and data handling](#security-and-data-handling)
- [Testing and troubleshooting](#testing-and-troubleshooting)
- [Current limitations and future improvements](#current-limitations-and-future-improvements)

## Problem statement

Students frequently have course material spread across PDFs, notes and different subjects. Preparing a revision plan manually can be time-consuming, and it is difficult to decide which topics deserve more attention before an exam.

MemoryLoop addresses this problem by connecting three parts of the learning process:

1. **Learn:** organize subjects and create structured study material.
2. **Practice:** attempt quizzes, recall flashcards and take mock examinations.
3. **Adapt:** use actual quiz results and logged study sessions to guide revision and monitor progress.

The aim is to help students study consistently and make informed decisions about what to review next.

## Core features

| Feature | Description |
| --- | --- |
| **Authentication** | Create an account and sign in using JWT-based authentication. Each account has its own learning data. |
| **My Subjects** | Create and manage multiple subjects, exam dates, descriptions, book colors, uploaded PDFs and topic lists. |
| **Study Material** | Extract topics from course PDFs or manually enter a syllabus. Students can edit and confirm extracted topics before generating organized topic-wise learning material. |
| **Study Schedule** | Choose one or more subjects, a date, optional topics and available study minutes. Generate a daily plan that prioritizes due reviews and respects the available time and exam deadlines. |
| **AI Quizzes** | Generate multiple-choice, short-answer or mixed quizzes. Choose saved topics, or enter a custom subject, and select difficulty and question count. Submit answers to receive scores and explanations. |
| **Revision Notes** | Generate concise, detailed or exam-focused notes from study material, including selected definitions, formulas, examples, comparisons and key concepts. |
| **Flashcards** | Generate reusable question-and-answer cards. Reveal answers and mark each card as remembered or needing revision to track recall. |
| **Mock Examinations** | Create a timed practice examination from a user-defined exam pattern, including sections, question types, duration, marks and optional MCQ negative marking. |
| **Performance** | Review quiz and mock-exam scores, weak and strong topics, untested topics, flashcard recall, study consistency and exam readiness. Generate an AI-written performance review. |
| **Progress Dashboard** | Follow study-session completion, syllabus revision, weekly study time, pending tasks and upcoming reviews. Generate a separate AI-written progress review. |

## How MemoryLoop works

1. A student signs up and logs into the application.
2. From the homepage, the student creates a subject and adds its exam date.
3. The student uploads a text-based course PDF or enters topic names manually.
4. Gemini extracts suggested topics from the uploaded material. The student reviews, edits and confirms the topic list.
5. MemoryLoop generates structured study material for selected topics, using the uploaded text when available or AI-generated explanations when no notes were supplied.
6. The student creates a study schedule, completes study sessions and records actual study minutes and understanding level.
7. The student practices using quizzes, revision notes, flashcards and mock examinations.
8. Quiz scores update the topic's spaced-repetition state and next revision date.
9. Performance and Progress Dashboard display database-backed statistics and generate AI feedback from the student's current data.

The nine feature pages use common subject IDs, topic IDs and account data. Study material is not recreated independently in every feature.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, JavaScript, HTML, CSS, React Router, Vite |
| Backend | Java 21, Spring Boot, Spring Web MVC, Spring JDBC |
| Authentication | Spring Security, JSON Web Tokens (JWT), BCrypt |
| Database | PostgreSQL |
| AI integration | Google Gemini API, Java HTTP client, Gson, structured JSON responses |
| PDF processing | Apache PDFBox |
| Build tools | Maven, npm |
| Containerization | Docker, Docker Compose |
| Frontend production server | Nginx |

The backend uses Spring JDBC and SQL queries for persistence. PDF text extraction, AI integration, quiz grading and scheduling run in the Java application; a separate Python service is not required.

## Architecture

```mermaid
flowchart TD
    U[Student] --> R[React frontend]
    R -->|REST requests through /api| P[Vite proxy or Nginx]
    P --> B[Spring Boot REST API]
    B --> A[Spring Security and JWT]
    B --> J[Spring JDBC]
    J <--> D[(PostgreSQL)]
    B --> F[Apache PDFBox]
    F --> L[PDF upload storage]
    B <-->|Structured JSON| G[Gemini API]
    B --> S[Java spaced-repetition scheduler]
    S --> J
    J --> T[Performance and progress statistics]
    T --> B
```

During local development, the React application runs on port **5173** and Spring Boot runs on port **8000**. Vite forwards requests beginning with `/api` to the backend, removing that prefix.

In Docker, Nginx serves the production React build and forwards the same API requests to Spring Boot on the internal Docker network. PostgreSQL and the backend are not exposed as public host ports in the supplied Compose configuration.

### Separation of responsibilities

- **React** collects input, displays learning content and presents saved results.
- **Spring Boot** validates requests, enforces authentication, manages subjects and topics, grades assessments, calculates statistics and stores data.
- **Gemini** generates explanations, questions, written-answer evaluation, study notes, flashcards and written reviews.
- **PostgreSQL** stores the source data that connects all features.
- **PDFBox** extracts readable text from uploaded PDFs.
- **SpacedRepetition.java** implements the adaptive review algorithm independently of the AI service.

## Adaptive study scheduling

### Simplified SM-2 algorithm

MemoryLoop uses a modified SM-2 approach to decide when a topic should be reviewed again. Each topic stores a repetition count, review interval, ease factor and next revision date.

The student's latest submitted quiz result for a topic on each study day is converted to a quality value:

| Topic score | Quality |
| --- | ---: |
| 90–100% | 5 |
| 75–89.99% | 4 |
| 60–74.99% | 3 |
| 40–59.99% | 2 |
| Greater than 0% and below 40% | 1 |
| 0% | 0 |

The ease factor starts at `2.50`. After an assessment:

```text
newEase = previousEase + 0.1
          - (5 - quality) × (0.08 + (5 - quality) × 0.02)
```

MemoryLoop constrains the ease factor to the range 1.3–4.0. The revision interval is calculated as follows:

- If quality is below 3, reset successful repetitions and set the interval to 1 day.
- For the first successful repetition, use a 1-day interval.
- For the second successful repetition, use a 6-day interval.
- For later successful repetitions, round the previous interval multiplied by the previous ease factor.
- Limit the computed interval to 1–365 days.

### Exam-aware adjustment

Ordinary spaced repetition does not account for an examination deadline. MemoryLoop caps the next revision date at the day before the subject's exam. When there is no remaining revision day, no new future review is assigned.

For example, if the computed next review is 7 days away but only 4 days remain until the examination, the algorithm moves the review to no later than the last day before the exam.

### Daily schedule generation

The scheduler considers the student's selected subjects, topic confirmation status, quiz performance, prior study sessions, next review dates and available study minutes.

The default task estimates are:

| Task type | Estimated duration |
| --- | ---: |
| First study | 40 minutes |
| Quiz practice | 20 minutes |
| Revision | 30 minutes |

Due revisions receive high priority. Exam dates and lower topic scores are used to order eligible tasks. The backend adds tasks only while they fit within the daily study budget and reports tasks that did not fit. Students can generate plans for other dates and record their actual study time, completion status and self-reported understanding.

The schedule is rule-based Java logic; Gemini does not decide the review intervals or override the exam deadlines.

## Performance and progress calculation

The application calculates its numerical metrics from stored records rather than asking the LLM to invent or estimate them.

### Exam readiness

```text
Exam readiness (%) = sum of latest quiz-based topic scores
                     / number of confirmed, active topics
```

Untested topics contribute zero.

For example, if four topics have latest scores of 80%, 60%, 100% and no assessment, readiness is:

```text
(80 + 60 + 100 + 0) / 4 = 60%
```

This is an understandable study indicator, not a prediction of actual marks in an examination.

### Syllabus progress

```text
Syllabus progress (%) = revised topics / total confirmed topics × 100
```

The dashboard distinguishes topics studied from topics revised. A topic may be covered without yet counting as revised.

### Other metrics

- Average quiz score and recent quiz history
- Latest topic scores and upcoming review dates
- Mock examination results, shown separately from quiz-based readiness
- Logged study minutes and completed or partial sessions
- Self-reported level of understanding
- Reviewed flashcards and recall percentage
- Weekly planned and completed tasks
- Study-day streaks and active study days

Performance focuses on learning quality, while Progress Dashboard focuses on study coverage, consistency and preparation pace.

## AI integration

MemoryLoop calls the Gemini API from the Spring Boot backend. The API key never needs to be included in the React source code.

The AI integration is used for:

- PDF-based topic extraction
- Topic-wise study material generation
- Multiple-choice and written quiz questions
- Written-answer evaluation and feedback
- Revision notes and flashcards
- Mock examination questions and written-answer evaluation
- Performance and progress reviews

AI-generated responses use structured JSON and are validated before use. Generated content is saved to PostgreSQL and reused when matching requests and applicable source versions are unchanged, reducing repeated API calls.

When a student changes learning material or the confirmed syllabus, content-version checks help prevent outdated generated material from being treated as current.

### Written AI reviews

The AI is given factual statistics calculated by Java, along with instructions not to invent activities, scores, study time or exam dates.

Both review types return a structured response containing:

```json
{
  "summary": "A concise review of the student's current learning data.",
  "positive_points": [],
  "concerns": [],
  "recommended_actions": []
}
```

The two prompts focus on different aspects of the same learning history. The generated review and its statistics snapshot are saved and reused when the snapshot is unchanged. Performance AI reviews use the seven-day quiz-history snapshot.

### Mock examination patterns

MemoryLoop does not claim to know the official format of an examination from its name alone. The student supplies the duration, sections, question types, question counts, marks and optional negative marking. Gemini generates the questions according to that pattern.

A supplied exam name is a label for the practice paper; generated papers are not official exam papers.

## Database design

Database name: **MemoryLoop** (case-sensitive).

The schema is maintained in a single file: `DATABASE_MEMORYLOOP/MemoryLoop.sql`.

| Table | Purpose |
| --- | --- |
| `users` | Accounts, password hashes and daily study preferences |
| `subjects` | Subject information, exam dates and content versions |
| `study_materials` | Uploaded file metadata and extracted PDF text |
| `topics` | Confirmed syllabus topics, study content and revision state |
| `assessments` | Saved quizzes and mock examinations |
| `assessment_sections` | Mock examination sections and marking patterns |
| `questions` | Assessment questions, options, correct answers and explanations |
| `assessment_attempts` | Quiz and mock examination attempts |
| `attempt_answers` | Submitted answers, marks and evaluation feedback |
| `study_days` | Daily study schedules and available time |
| `study_tasks` | Individual learning and revision tasks |
| `study_sessions` | Actual study duration, understanding and completion |
| `revision_notes` | Generated revision notes for topics |
| `flashcard_decks` | Saved flashcard collections |
| `flashcards` | Flashcard questions and answers |
| `flashcard_reviews` | Recall history |
| `ai_reviews` | Saved AI feedback and statistics snapshots |

A user can have many subjects, and a subject can have many course materials and topics. Assessments, notes, flashcards and study tasks connect to this shared learning data. Foreign keys and ownership checks help keep the records consistent and associated with the appropriate account.

## Project structure

```text
MemoryLoop/
├── BACKEND_MEMORYLOOP/
│   ├── src/
│   │   └── main/
│   │       ├── java/com/memoryloop/
│   │       │   ├── controller/
│   │       │   ├── security/
│   │       │   ├── services/
│   │       │   └── MemoryLoopApplication.java
│   │       └── resources/
│   │           └── application.properties
│   ├── pom.xml
│   ├── Dockerfile
│   └── .dockerignore
├── REACT_MEMORYLOOP/
│   ├── public/
│   │   ├── ML_img/
│   │   └── MemoryLoop.css
│   ├── src/
│   │   ├── App.jsx
│   │   ├── Login.jsx
│   │   ├── Home.jsx
│   │   ├── MySubjects.jsx
│   │   ├── SubjectSetup.jsx
│   │   ├── StudyMaterial.jsx
│   │   ├── Schedule.jsx
│   │   ├── AssessmentPages.jsx
│   │   ├── RevisionNotes.jsx
│   │   ├── Flashcards.jsx
│   │   ├── Dashboard.jsx
│   │   ├── LearningTools.jsx
│   │   ├── api.js
│   │   └── CSS and helper files
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   ├── nginx.conf
│   ├── Dockerfile
│   └── .dockerignore
├── DATABASE_MEMORYLOOP/
│   └── MemoryLoop.sql
├── FRONTEND_MEMORYLOOP/       # Original HTML/CSS/JS design prototypes
├── Start-Backend.ps1
├── Start-React.ps1
├── compose.yaml
├── .env.example
├── .gitignore
└── README.md
```

The production interface is in `REACT_MEMORYLOOP`. The original HTML prototypes are retained as design references and are not required to run the React application. Local uploads, generated build folders and the real `.env` file are not part of the repository.

## Run with Docker

### Requirements

- Docker Engine and Docker Compose v2 (Docker Desktop is suitable on Windows)
- Internet access for initial image downloads and Gemini API calls
- A working Google Gemini API key

Open a terminal in the project root after cloning or downloading the repository.

### 1. Configure environment variables

Copy the example configuration:

```powershell
Copy-Item .env.example .env
```

On Linux or macOS:

```bash
cp .env.example .env
```

Edit the new `.env` file:

```dotenv
DB_USERNAME=postgres
DB_PASSWORD=replace_with_a_new_password
JWT_SECRET=replace_with_random_base64_secret
GEMINI_API_KEY=replace_with_your_gemini_key
```

Generate a random 32-byte Base64 JWT signing secret in Windows PowerShell:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```

Copy the output into `JWT_SECRET`. On Linux or macOS, if OpenSSL is installed, `openssl rand -base64 32` is an alternative.

Use a new password for the container database and replace the Gemini placeholder with your own working key. Keep `.env` private and commit only `.env.example`.

### 2. Build and start the application

Start Docker Desktop on Windows. Stop any local React server occupying port 5173. From the project root:

```bash
docker compose up --build -d
```

Check the containers and backend logs:

```bash
docker compose ps
docker compose logs -f backend
```

The first build may take several minutes. Wait until PostgreSQL has initialized and Spring Boot has started.

### 3. Open MemoryLoop

Visit [http://localhost:5173](http://localhost:5173).

The Docker application uses a **fresh PostgreSQL database** initialized from the merged SQL file. Create a new account rather than expecting accounts from a separate local PostgreSQL installation to appear.

The Compose configuration uses named volumes for PostgreSQL data and uploaded course PDFs.

### 4. Stop or restart

```bash
docker compose down
```

This stops and removes the containers while retaining their named volumes. To start them again:

```bash
docker compose up -d
```

Avoid `docker compose down -v` unless you intentionally want to remove the saved container database and uploaded-file volumes. The SQL initialization file runs automatically for a new database volume, not on every start.

## Run locally without Docker

### Requirements

- Java JDK 21 or a later compatible JDK
- Apache Maven
- Node.js 22 (a version compatible with the project's Vite dependency)
- npm
- PostgreSQL
- A working Gemini API key

Verify that the tools are installed:

```powershell
java -version
mvn -version
node -v
npm -v
```

### 1. Initialize the local database

1. Open pgAdmin or connect to your PostgreSQL server.
2. Create a database named exactly `MemoryLoop`.
3. Open the Query Tool for that database.
4. Run the full contents of `DATABASE_MEMORYLOOP/MemoryLoop.sql`.

The schema creates the required tables and includes the supported upgrade checks. Do not execute the file against an unrelated database.

### 2. Start the backend

From the project root, in Windows PowerShell:

```powershell
.\Start-Backend.ps1
```

The launcher checks port 8000, then prompts for the local PostgreSQL credentials and Gemini key if required. It also creates a local signing key. The Windows credentials are saved outside the project folder in an encrypted local configuration for the current Windows account.

To update credentials when necessary:

```powershell
.\Start-Backend.ps1 -UpdateSecrets
```

If Windows blocks a downloaded script, review its contents before unblocking that specific trusted file, or run the backend manually.

For manual startup, enter the database username, password, Gemini key and a randomly generated Base64 signing secret as process environment variables in the same terminal in which Maven runs. The required names are `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` and `GEMINI_API_KEY`. Then run:

```powershell
cd BACKEND_MEMORYLOOP
mvn spring-boot:run
```

The backend defaults to `jdbc:postgresql://localhost:5432/MemoryLoop` and port 8000. An optional `DB_URL` can override the database connection URL. Spring Boot does not automatically load the Docker `.env` file during this manual startup.

### 3. Start the React frontend

In a second terminal, from the root:

```powershell
.\Start-React.ps1
```

Or start it manually:

```powershell
cd REACT_MEMORYLOOP
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Both the backend and frontend must be running for local development.

### 4. Production builds

```powershell
cd REACT_MEMORYLOOP
npm run build
cd ..\BACKEND_MEMORYLOOP
mvn clean package
```

The React production bundle is created in `dist/`, and Maven packages the backend into a JAR under `target/`.

## REST API reference

The following routes are representative of the implemented Spring Boot API. Use the local backend base URL `http://localhost:8000` when calling it directly. Through React or the Docker frontend, use `/api` before the route.

Except for account creation and login, authenticated requests require:

```http
Authorization: Bearer <access_token>
```

### Authentication and subject management

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/signup` | Register a student |
| POST | `/login` | Authenticate and receive an access token |
| GET | `/me` | Retrieve account details and study preferences |
| GET / POST | `/subjects` | List or create subjects |
| GET / PUT / DELETE | `/subjects/{subjectId}` | Retrieve, edit or delete a subject |
| GET / POST | `/subjects/{subjectId}/materials` | List or upload PDF material |
| GET / DELETE | `/subjects/{subjectId}/materials/{materialId}` | Retrieve or delete material |
| POST | `/subjects/{subjectId}/topics/extract` | Extract syllabus topics |
| GET / POST / PUT | `/subjects/{subjectId}/topics` | List, add or update the topic collection |
| PUT / DELETE | `/subjects/{subjectId}/topics/{topicId}` | Edit or remove a topic |
| POST | `/subjects/{subjectId}/topics/confirm` | Confirm extracted or manually entered topics |
| POST | `/subjects/{subjectId}/topics/{topicId}/content/generate` | Generate topic study content |
| GET | `/subjects/{subjectId}/topics/{topicId}/content` | Retrieve topic study content |

PDF upload uses a multipart request with a file field named `file`.

### Learning, practice and scheduling

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/quizzes/generate` | Generate or retrieve matching saved quiz |
| GET | `/quizzes` | List saved quizzes |
| GET | `/quizzes/{quizId}` | Retrieve quiz questions |
| POST | `/quizzes/{quizId}/attempts` | Start or resume an attempt |
| POST | `/quizzes/{quizId}/attempts/{attemptId}/submit` | Submit and grade answers |
| GET | `/quizzes/{quizId}/attempts/{attemptId}` | Retrieve submitted results |
| PUT | `/schedule/settings` | Update daily study availability |
| POST | `/schedule/generate` | Generate a daily plan |
| GET | `/schedule?date=YYYY-MM-DD` | Retrieve a daily plan |
| POST | `/schedule/reviews/refresh` | Recalculate topic review dates |
| PUT | `/schedule/tasks/{taskId}/session` | Record study activity |
| POST | `/revision-notes/generate` | Generate revision notes |
| GET | `/revision-notes?subject_id={subjectId}` | List available topics and saved notes |
| GET | `/revision-notes/{noteId}` | Read saved revision notes |
| POST | `/flashcards/generate` | Generate a flashcard deck |
| GET | `/flashcards/decks` | List decks |
| GET | `/flashcards/decks/{deckId}` | Retrieve cards in a deck |
| POST | `/flashcards/cards/{cardId}/review` | Record recall feedback |

### Mock exams and dashboards

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/mock-exams/generate` | Generate a paper from a user-defined pattern |
| GET | `/mock-exams` | List saved papers |
| GET | `/mock-exams/{examId}` | Retrieve an examination paper |
| POST | `/mock-exams/{examId}/attempts` | Start or resume timed attempt |
| GET | `/mock-exams/{examId}/attempts/{attemptId}` | Retrieve attempt state or evaluated results |
| POST | `/mock-exams/{examId}/attempts/{attemptId}/submit` | Submit the paper for evaluation |
| GET | `/dashboard/performance` | Retrieve learning quality statistics |
| GET | `/dashboard/progress` | Retrieve study progress statistics |
| POST | `/dashboard/performance/review` | Generate written AI performance feedback |
| POST | `/dashboard/progress/review` | Generate written AI progress feedback |

## Security and data handling

- Passwords are hashed with BCrypt before storage.
- JWT-based authentication is used to protect account-specific endpoints.
- The frontend attaches the JWT to authenticated API requests and redirects to login when the session expires.
- Subject, topic, material and assessment operations include account ownership checks.
- The application uses parameterized SQL through Spring JDBC.
- Credentials are supplied through environment variables instead of hardcoding secrets.
- PDF uploads are limited to 10 MB and validated before processing.
- The app reports when no extractable text is found rather than pretending to understand scanned or handwritten content.
- Assessment responses shown before submission do not contain the correct answers or explanations.
- Mock examination timing is validated by the backend.
- Study material or selected statistical data may be sent to Gemini when an AI feature is used. Do not upload confidential documents.
- Uploaded PDFs, local credentials, database contents and generated build artifacts should not be committed to GitHub.

This project is intended for local educational demonstrations. A public production deployment would require additional security, privacy, monitoring and operational controls.

## Testing and troubleshooting

### Manual integration checklist

- [ ] Register a new account, sign in, sign out and sign in again.
- [ ] Create multiple subjects with different exam dates.
- [ ] Upload a text-based PDF and confirm extracted topics.
- [ ] Create another subject with manually entered topics and generate material without a PDF.
- [ ] Generate, complete and review a quiz.
- [ ] Verify that quiz performance affects the topic's review date.
- [ ] Generate a daily schedule and log a completed or partial study session.
- [ ] Generate revision notes and reopen saved content.
- [ ] Generate flashcards and record remembered / needs-revision feedback.
- [ ] Create and submit a timed mock examination.
- [ ] Verify the Performance and Progress Dashboard metrics and AI reviews.
- [ ] Confirm that separate accounts cannot access each other's learning data.
- [ ] Build and start all Docker services, then verify data persists after restarting.

**Project status:** The local feature workflows have been tested during development. Docker configuration is included; the complete containerized run still needs end-to-end verification.

### Common issues

| Issue | Solution |
| --- | --- |
| `npm ERR! ENOENT` or missing package.json | Run npm commands inside `REACT_MEMORYLOOP`. |
| Port 8000 already in use | Stop the previous backend instance before starting another local instance. |
| Port 5173 already in use | Stop Vite before starting the Docker frontend, or stop Docker before starting Vite. |
| HTTP 401 | Sign in again; the access token may be expired or invalid. |
| HTTP 400 during topic generation | Confirm required topics/material and check the returned error message. |
| HTTP 500 or a missing database column | Verify that the merged SQL schema was executed in the correct database. |
| HTTP 502 during AI generation | Verify the API key, supported model, internet access and Gemini availability or quota. |
| PDF contains no readable text | Use a text-based PDF or manually enter the topics. |
| Docker image download timeout | Retry `docker pull postgres:18-alpine`, then rerun Compose. This is a network download error, not a Java compilation failure. |
| Docker database has no prior account | The container database is independent of the local PostgreSQL database. Register a new account. |

For container startup errors, use `docker compose logs backend` or `docker compose logs db`. Do not share actual secrets or your `.env` file when reporting errors.

## Current limitations and future improvements

- PDFBox extracts text but does not perform OCR for scanned or handwritten documents.
- Generated content and written-answer grading can be imperfect and should be reviewed by students.
- Exam patterns are supplied by the student; official exam formats are not independently verified.
- Study-duration estimates use predefined task durations and actual study minutes are manually reported.
- Exam readiness is a simple quiz-based indicator and not a guaranteed exam result.
- AI features require a working Gemini API key, internet access and available API quota.

Possible future improvements include OCR support, more flexible study-block lengths, reminder notifications, exportable study resources, automated integration tests and a publicly hosted deployment with additional security controls.

## Project purpose

MemoryLoop demonstrates how a full-stack application can combine AI-assisted content generation, relational database design and a deterministic learning algorithm. Rather than using AI for every decision, it separates generative tasks from the backend logic that manages scheduling, calculations, authentication and persistence.
