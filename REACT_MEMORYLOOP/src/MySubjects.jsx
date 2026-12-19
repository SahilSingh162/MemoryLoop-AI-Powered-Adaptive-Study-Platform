import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "./api";
import { bookStyle, dateInput, examLabel, initials, subjectBody } from "./subjectUtils";

function SubjectDialog({ subject, mode, onClose, onSaved }) {
  const dialog = useRef(null);
  const [description, setDescription] = useState(subject.description || "");
  const [colour, setColour] = useState(subject.subject_colour || bookStyle(subject.id)[1]);
  const [name, setName] = useState(subject.subject_name);
  const [date, setDate] = useState(dateInput(subject.exam_date));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editing = mode === "edit";

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(`/subjects/${subject.id}`, {
        method: editing ? "PUT" : "DELETE",
        ...(editing ? { body: subjectBody(name, date, description, colour) } : {}),
      });
      onSaved(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function cancel(event) {
    event.preventDefault();
    if (!busy) onClose();
  }

  return editing ? (
    <dialog ref={dialog} id="MemoryLoop_editsubject_popup"
      aria-labelledby="MemoryLoop_editsubject_heading1" onCancel={cancel}>
      <form id="MemoryLoop_editsubject_form" onSubmit={save}>
        <div className="MemoryLoop_editsubject_container1">
          <h2 id="MemoryLoop_editsubject_heading1">Edit Your Subject</h2>
          <button type="button" id="MemoryLoop_editsubject_btn1" aria-label="Close" disabled={busy} onClick={cancel}>×</button>
        </div>
        <div className="MemoryLoop_editsubject_container2">
          <div className="MemoryLoop_editsubject_container2_1">
            <div id="MemoryLoop_editsubject_book" style={{ backgroundColor: colour }}>
              <span></span>
              <h2 id="MemoryLoop_editsubject_initial">{initials(name)}</h2>
              <h3 id="MemoryLoop_editsubject_bookname">{name}</h3>
              <hr /><hr />
            </div>
            <p>Live Book Preview</p>
          </div>
          <div className="MemoryLoop_editsubject_container2_2">
            <section id="MemoryLoop_editsubject_section1">
              <label htmlFor="MemoryLoop_editsubject_input1">Subject Name</label>
              <input id="MemoryLoop_editsubject_input1" name="subject_name" value={name}
                maxLength={150} onChange={e => setName(e.target.value)} required disabled={busy} />
            </section>
            <section id="MemoryLoop_editsubject_section2">
              <label htmlFor="MemoryLoop_editsubject_input2">Examination Date</label>
              <input type="date" id="MemoryLoop_editsubject_input2" name="exam_date" value={date}
                min={dateInput()} onChange={e => setDate(e.target.value)} required disabled={busy} />
            </section>
            <label className="ml_detail">Description
              <textarea maxLength={500} disabled={busy} value={description} onChange={e => setDescription(e.target.value)} />
            </label>
            <label className="ml_detail">Book colour
              <input type="color" disabled={busy} value={colour} onChange={e => setColour(e.target.value)} />
            </label>
          </div>
        </div>
        {error && <p className="ml_error" role="alert">{error}</p>}
        <div className="MemoryLoop_editsubject_container3">
          <button type="button" id="MemoryLoop_editsubject_btn2" onClick={cancel} disabled={busy}>Cancel</button>
          <button type="submit" id="MemoryLoop_editsubject_btn3" disabled={busy}>{busy ? "Saving..." : "Save Changes"}</button>
        </div>
      </form>
    </dialog>
  ) : (
    <dialog ref={dialog} id="MemoryLoop_delete_popup" aria-labelledby="MemoryLoop_delete_heading1" onCancel={cancel}>
      <form onSubmit={save}>
        <div className="MemoryLoop_delete_container1">
          <button type="button" id="MemoryLoop_delete_btn1" aria-label="Close" onClick={cancel} disabled={busy}>×</button>
        </div>
        <div className="MemoryLoop_delete_container2">
          <section id="MemoryLoop_delete_section1">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6H21" /><path d="M8 6V3H16V6" /><path d="M5 6L6 21H18L19 6" /><path d="M10 10V17M14 10V17" />
            </svg>
          </section>
          <h2 id="MemoryLoop_delete_heading1">Delete Subject?</h2>
          <p id="MemoryLoop_delete_para1">Are you sure you want to delete <strong id="MemoryLoop_delete_name">{subject.subject_name}</strong>?</p>
          <p id="MemoryLoop_delete_para2">This permanently deletes the subject, uploaded PDFs and related history.</p>
        </div>
        {error && <p className="ml_error" role="alert">{error}</p>}
        <div className="MemoryLoop_delete_container3">
          <button type="button" id="MemoryLoop_delete_btn2" onClick={cancel} disabled={busy}>Cancel</button>
          <button type="submit" id="MemoryLoop_delete_btn3" disabled={busy}>{busy ? "Deleting..." : "Delete Subject"}</button>
        </div>
      </form>
    </dialog>
  );
}

export default function MySubjects({ onLogout }) {
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [dialog, setDialog] = useState(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest("/subjects", { signal: controller.signal })
      .then(setSubjects)
      .catch(err => { if (err.name !== "AbortError") setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  function handleSaved(text) {
    setDialog(null);
    setMessage(text);
    setRefresh(value => value + 1);
  }

  return (
    <main className="MemoryLoop_subject_parent0" id="MemoryLoop_subject_parent0">
      <div className="MemoryLoop_subject_container1">
        <section id="MemoryLoop_subject_section1">
          <h1 id="MemoryLoop_subject_heading1">Your Learning Library</h1>
          <p id="MemoryLoop_subject_para1">Manage your subjects, PDFs and syllabus topics.</p>
        </section>
        <div className="ml_subject_actions">
          <Link className="ml_secondary" to="/home">Home</Link>
          <button id="MemoryLoop_subject_btn1" onClick={() => navigate("/subjects/new")}>+ Add Subject</button>
          <button className="ml_secondary" onClick={onLogout}>Logout</button>
        </div>
      </div>
      {loading && <p role="status">Loading subjects...</p>}
      {error && <p className="ml_error" role="alert">{error} <button className="ml_secondary" onClick={() => setRefresh(v => v + 1)}>Retry</button></p>}
      {message && <p className="ml_success" role="status">{message}</p>}
      {!loading && !error && (
        <div className="MemoryLoop_subject_container2">
          <div className="MemoryLoop_subject_container3">
            {subjects.map(subject => (
              <div className="MemoryLoop_subject_book1" key={subject.id}>
                <button type="button" className={`MemoryLoop_subject_book ${bookStyle(subject.id)[0]} ml_book_button`}
                  style={{background: subject.subject_colour || undefined}} title={subject.description || undefined}
                  onClick={() => navigate(`/subjects/${subject.id}/setup`)} aria-label={`Open ${subject.subject_name}`}>
                  <span className="MemoryLoop_subject_initial">{initials(subject.subject_name)}</span>
                  <div className="MemoryLoop_subject_lines"></div>
                </button>
                <div className="MemoryLoop_subject_shelf"></div>
                <h3>{subject.subject_name}</h3>
                <p>Exam: {examLabel(subject.exam_date)}</p>
                <div className="ml_subject_actions ml_book_actions">
                  <Link to={`/subjects/${subject.id}/setup`}>Topics &amp; PDFs</Link>
                  <Link to={`/study-material/${subject.id}`}>Study</Link>
                  <button onClick={() => setDialog({ mode: "edit", subject })}>Edit</button>
                  <button onClick={() => setDialog({ mode: "delete", subject })}>Delete</button>
                </div>
              </div>
            ))}
            <div className="MemoryLoop_subject_book1">
              <button id="MemoryLoop_subject_btn2" onClick={() => navigate("/subjects/new")}><span>+</span>Add Subject</button>
            </div>
          </div>
        </div>
      )}
      {dialog && <SubjectDialog {...dialog} onClose={() => setDialog(null)} onSaved={handleSaved} />}
    </main>
  );
}
