import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { clearToken, getToken } from "./api";
import Login from "./Login";
import "./auth.css";
import "./subjects.css";
import Home from "./Home";
import MySubjects from "./MySubjects";
import SubjectSetup from "./SubjectSetup";
import StudyMaterial from "./StudyMaterial";
import Schedule from "./Schedule";
import { QuizPage, MockExamPage } from "./AssessmentPages";
import RevisionNotes from "./RevisionNotes";
import Flashcards from "./Flashcards";
import Dashboard from "./Dashboard";
import "./learningTools.css";

export default function App() {
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getToken()));
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    function handleExpired() {
      setLoggedIn(false);
      setSessionExpired(true);
    }

    window.addEventListener("memoryloop:auth-expired", handleExpired);

    return () => {
      window.removeEventListener("memoryloop:auth-expired", handleExpired);
    };
  }, []);

  function handleLogin() {
    setLoggedIn(true);
    setSessionExpired(false);
  }

  function handleLogout() {
    clearToken();
    Object.keys(sessionStorage).filter(key => key.startsWith("memoryloop_draft_")).forEach(key => sessionStorage.removeItem(key));
    setLoggedIn(false);
    setSessionExpired(false);
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            loggedIn ? (
              <Navigate to="/home" replace />
            ) : (
              <Login onLogin={handleLogin} sessionExpired={sessionExpired} />
            )
          }
        />

        <Route path="/home" element={loggedIn ? <Home onLogout={handleLogout} /> : <Navigate to="/login" replace />} />

        <Route
          path="/subjects"
          element={
            loggedIn ? (
              <MySubjects onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route path="/subjects/new" element={loggedIn ? <SubjectSetup /> : <Navigate to="/login" replace />} />
        <Route path="/subjects/:subjectId/setup" element={loggedIn ? <SubjectSetup /> : <Navigate to="/login" replace />} />
        <Route path="/study-material/:subjectId?" element={loggedIn ? <StudyMaterial /> : <Navigate to="/login" replace />} />
        <Route path="/subjects/:subjectId/material" element={loggedIn ? <StudyMaterial /> : <Navigate to="/login" replace />} />

        <Route path="/study-schedule" element={loggedIn ? <Schedule /> : <Navigate to="/login" replace />} />
        <Route path="/quizzes" element={loggedIn ? <QuizPage /> : <Navigate to="/login" replace />} />
        <Route path="/revision-notes" element={loggedIn ? <RevisionNotes /> : <Navigate to="/login" replace />} />
        <Route path="/flashcards" element={loggedIn ? <Flashcards /> : <Navigate to="/login" replace />} />
        <Route path="/mock-exams" element={loggedIn ? <MockExamPage /> : <Navigate to="/login" replace />} />
        <Route path="/performance" element={loggedIn ? <Dashboard key="performance" type="performance" /> : <Navigate to="/login" replace />} />
        <Route path="/progress" element={loggedIn ? <Dashboard key="progress" type="progress" /> : <Navigate to="/login" replace />} />

        <Route
          path="*"
          element={<Navigate to={loggedIn ? "/home" : "/login"} replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}
