MEMORYLOOP — React integration: Login and My Subjects
=====================================================
This is an update to an EXISTING Vite + React project, not a separate npm project.
No changes to your Java controllers or database are required by this update.

1. Stop Vite with Ctrl+C in the terminal.
2. Open your existing REACT_MEMORYLOOP folder in VS Code.
3. Extract all files in this ZIP directly into REACT_MEMORYLOOP, replacing
   matching files. Do not extract into a separate nested directory.
   index.html, vite.config.js, src, and your existing package.json must be
   next to one another. Your package.json and dependencies are not replaced.
4. Ensure your original FRONTEND_MEMORYLOOP/MemoryLoop.css is copied into
   REACT_MEMORYLOOP/public/MemoryLoop.css.
   Copy the original ML_img folder into REACT_MEMORYLOOP/public/ML_img.
5. Open a terminal inside REACT_MEMORYLOOP.
   npm install
   npm install react-router-dom
   npm run dev
6. Start the Java backend (mvn spring-boot:run) in a SEPARATE terminal,
   in BACKEND_MEMORYLOOP, with the existing DB/JWT/Gemini settings.
7. Visit http://localhost:5173/login. Log in and check the real subject list.
   If still showing Vite starter, verify src/App.jsx and src/main.jsx were
   replaced in the folder where npm run dev is running.

Flow:
- Login -> My Subjects -> Add Subject -> manually add topics, or select PDF(s)
  and click Extract Topics with AI. Each PDF is sent separately as required
  by MaterialController. Review and correct topic names -> Confirm Syllabus.
- A subject row is created before uploading/extracting, since the Java API
  requires a subject ID. If AI or upload fails, use Topics & PDFs on that
  book in the library to resume. Already uploaded files are not resent
  during a normal retry in this form.
- Confirm -> Study Material. Select a topic to load saved study content or
  generate it on demand. The complete Study Material design comes next.
- Edit and Delete use actual Spring Boot routes. Test deletion only with
  an expendable subject.
- The backend accepts subject_name and exam_date only: subject description
  and custom colour selection are not available. Colours are derived from ID.
- PDF upload: 10 MB per file, text-based PDF required.
- Date-only values are preserved; timestamp exam dates are displayed in the
  browser's local timezone (assumes the same timezone as the backend).
- No backend credentials are put into the React source.

Validation: route/payload shapes checked against the three Java controllers.
Local Spring Boot/PostgreSQL/Gemini end-to-end testing must be done on your PC.
