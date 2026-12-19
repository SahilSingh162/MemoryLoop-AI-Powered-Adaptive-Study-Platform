import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "./api";
import { bookStyle, dateInput, initials, subjectBody } from "./subjectUtils";

function topicRows(topics) {
  return topics.map(topic => ({ ...topic, key: "saved-" + topic.id }));
}

export default function SubjectSetup() {
  const { subjectId: routeId } = useParams();
  return <SubjectForm key={routeId || "new"} routeId={routeId} />;
}

function SubjectForm({ routeId }) {
  const navigate = useNavigate();
  const [subjectId, setSubjectId] = useState(routeId || null);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [colour, setColour] = useState("");
  const [files, setFiles] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [savedTopics, setSavedTopics] = useState([]);
  const [rows, setRows] = useState(routeId ? [] : [{ key: "new-0", topic_name: "" }]);
  const [nextKey, setNextKey] = useState(1);
  const [loading, setLoading] = useState(Boolean(routeId));
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!routeId) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const path = "/subjects/" + routeId;
    Promise.all([
      apiRequest(path, options),
      apiRequest(path + "/materials", options),
      apiRequest(path + "/topics", options),
    ]).then(([subject, uploaded, topics]) => {
      setSubjectId(subject.id);
      setDescription(subject.description || "");
      setColour(subject.subject_colour || "");
      setName(subject.subject_name);
      setDate(dateInput(subject.exam_date));
      setMaterials(uploaded);
      setSavedTopics(topics);
      setRows(topics.length ? topicRows(topics) : [{ key: "new-0", topic_name: "" }]);
    }).catch(err => {
      if (err.name !== "AbortError") setLoadError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [routeId]);

  function addFiles(event) {
    const selected = Array.from(event.target.files);
    setError("");
    const accepted = [];
    for (const file of selected) {
      if (!/\.pdf$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
        setError("Select readable PDF files up to 10 MB each. Invalid files were skipped.");
      } else if (![...files, ...accepted].some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) {
        accepted.push(file);
      }
    }
    setFiles(old => [...old, ...accepted]);
    event.target.value = "";
  }

  function addRow() {
    setRows(old => [...old, { key: "new-" + nextKey, topic_name: "", is_confirmed: false }]);
    setNextKey(key => key + 1);
  }

  function validatedRows() {
    const valid = rows.filter(row => row.id || row.topic_name.trim())
      .map(row => ({ ...row, topic_name: row.topic_name.trim() }));
    if (valid.some(row => !row.topic_name || row.topic_name.length > 255)) {
      throw new Error("Each topic must contain 1–255 characters.");
    }
    if (new Set(valid.map(row => row.topic_name.toLowerCase())).size !== valid.length) {
      throw new Error("Remove duplicate topic names before continuing.");
    }
    return valid;
  }

  async function createSubject() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest("/subjects", {
        method: "POST",
        body: subjectBody(name, date, description, colour || bookStyle(null)[1])
      });
      navigate("/subjects/" + result.subject_id + "/setup", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadFiles(id) {
    for (const file of files) {
      setMessage("Uploading " + file.name + "...");
      const form = new FormData();
      form.append("file", file);
      const result = await apiRequest(`/subjects/${id}/materials`, { method: "POST", body: form });
      setMaterials(old => [...old, { id: result.material_id, file_name: result.file_name, extraction_status: "EXTRACTED" }]);
      setFiles(old => old.filter(item => item !== file));
    }
  }

  async function removePdf(material) {
    if (busy || !window.confirm("Remove " + material.file_name + "? Saved study material will need updating.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await apiRequest("/subjects/" + subjectId + "/materials/" + material.id, { method: "DELETE" });
      setMaterials(old => old.filter(item => item.id !== material.id));
      setMessage(response.message + ". Review topics before generating new content.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function run(action) {
    if (busy || loading || loadError) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const valid = validatedRows();
      if (action === "extract" && !files.length && !materials.length) {
        throw new Error("Select at least one PDF before extracting topics.");
      }
      if (action === "confirm" && files.length) {
        throw new Error("Extract topics from the selected PDFs first, then review and confirm them.");
      }
      if (action === "confirm" && !valid.length) {
        throw new Error("Extract topics from a PDF or manually add at least one topic first.");
      }
      const id = subjectId;
      await uploadFiles(id);
      const path = `/subjects/${id}/topics`;
      if (action === "extract") {
        setMessage("AI is extracting topics. Please wait...");
        const result = await apiRequest(path + "/extract", { method: "POST" });
        // Preserve local edits and removals. Only append new suggestions from this run.
        const oldIds = new Set(savedTopics.map(t => t.id));
        const typed = new Set(valid.map(t => t.topic_name.toLowerCase()));
        const suggestions = result.topics.filter(t => !oldIds.has(t.id) && !typed.has(t.topic_name.toLowerCase()));
        const current = result.topics.filter(t => oldIds.has(t.id));
        if (current.length !== savedTopics.length || current.some((t,i) => t.topic_name !== savedTopics[i].topic_name)) {
          throw new Error("Another edit changed this syllabus. Reopen the book before saving.");
        }
        setSavedTopics(result.topics);
        setRows([...valid, ...topicRows(suggestions)]);
        setMessage(result.message + ". Review and edit your topic list before confirming.");
      } else {
        setMessage("Saving the complete topic list...");
        await apiRequest(path, { method: "PUT", body: {
          original_topics: savedTopics.map(t => ({ id: t.id, topic_name: t.topic_name, is_confirmed: t.is_confirmed })),
          names: valid.map(t => t.topic_name)
        } });
        navigate(`/subjects/${id}/material`, { replace: true });
      }
    } catch (err) {
      setError(err.message);
      setMessage("");
    } finally {
      setBusy(false);
    }
  }

  if (loading || loadError) return (
    <main className="MemoryLoop_addsubject_parent0">
      <Link to="/subjects">Back to My Subjects</Link>
      <p role={loadError ? "alert" : "status"}>{loadError || "Loading subject..."}</p>
    </main>
  );

  return (
    <main className="MemoryLoop_addsubject_parent0" id="MemoryLoop_addsubject_parent0">
      <div className="MemoryLoop_addsubject_container1">
        <h1>{routeId ? "Manage Study Materials & Topics" : "Add a New Subject"}</h1>
        <p>{subjectId ? "Upload PDFs or add topics, then confirm your syllabus." : "Save the subject first. You can add PDFs and topics in the next step."}</p>
      </div>
      <form id="MemoryLoop_addsubject_form" onSubmit={event => { event.preventDefault(); subjectId ? run("confirm") : createSubject(); }}>
        <div className="MemoryLoop_addsubject_container2">
          <div className="MemoryLoop_addsubject_container2_1">
            <h2>Subject Details</h2>
            <section id="MemoryLoop_addsubject_section1">
              <label htmlFor="MemoryLoop_addsubject_input1">Subject Name</label>
              <input id="MemoryLoop_addsubject_input1" name="subject_name" placeholder="Enter subject name"
                value={name} onChange={e => setName(e.target.value)} maxLength={150} required disabled={busy || Boolean(subjectId)} />
            </section>
            <section id="MemoryLoop_addsubject_section2">
              <label htmlFor="MemoryLoop_addsubject_input2">Examination Date</label>
              <input id="MemoryLoop_addsubject_input2" name="exam_date" type="date"
                value={date} min={dateInput()} onChange={e => setDate(e.target.value)} required disabled={busy || Boolean(subjectId)} />
            </section>
            <label className="ml_detail">Description
              <textarea maxLength={500} value={description} onChange={e => setDescription(e.target.value)} disabled={busy || Boolean(subjectId)} />
            </label>
            <label className="ml_detail">Book colour
              <input type="color" value={colour || bookStyle(subjectId)[1]} onChange={e => setColour(e.target.value)} disabled={busy || Boolean(subjectId)} />
            </label>
            {subjectId && <p className="ml_success">Subject saved. Uploaded PDFs are saved separately. Reopen via My Subjects → Topics &amp; PDFs.</p>}
            <div className="MemoryLoop_addsubject_container2_4">
              <div id="MemoryLoop_addsubject_book" style={{ backgroundColor: colour || bookStyle(subjectId)[1] }}>
                <span></span>
                <h2 id="MemoryLoop_addsubject_initial">{initials(name)}</h2>
                <h3 id="MemoryLoop_addsubject_bookname">{name || "Subject Name"}</h3>
                <hr /><hr />
              </div>
              <p>Subject Book Preview</p>
            </div>
          </div>
          {subjectId && <div className="MemoryLoop_addsubject_container2_2">
            <h2>Study Materials & Topics</h2>
            <section id="MemoryLoop_addsubject_section5">
              <img src="/ML_img/img3.png" alt="Study Materials" />
              <h3>Upload PDF Files</h3>
              <p>Select text-based PDFs (up to 10 MB each).</p>
              <input type="file" id="MemoryLoop_addsubject_input3" name="files"
                accept=".pdf,application/pdf" multiple disabled={busy} onChange={addFiles} />
            </section>
            <div id="MemoryLoop_addsubject_filelist">
              {!materials.length && !files.length && <p>No files selected yet.</p>}
              {materials.map(material => <p key={material.id}>{material.file_name} — Uploaded{" "}<button type="button" className="ml_secondary" disabled={busy} onClick={() => removePdf(material)}>Remove PDF</button></p>)}
              {files.map((file, index) => <p key={index}>{file.name} — Ready to upload{" "}
                <button className="ml_secondary" type="button" disabled={busy} onClick={() => setFiles(old => old.filter(item => item !== file))}>Remove</button></p>)}
            </div>
            <button type="button" id="MemoryLoop_addsubject_btn1" disabled={busy || (!files.length && !materials.length)} onClick={() => run("extract")}>
              Extract Topics with AI
            </button>
            <section id="MemoryLoop_addsubject_section6">
              <h2>Review & Add Topics</h2>
              <span id="MemoryLoop_addsubject_topiccount">{rows.filter(row => row.topic_name.trim()).length} Topics</span>
            </section>
            <p>Confirm to save your edits. A different topic name starts a separate history. Re-entering a removed name restores its history. Capitalization changes keep the same history.</p>
            <div id="MemoryLoop_addsubject_topiclist">
              {rows.map((row, index) => (
                <section key={row.key}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <input name="topics" value={row.topic_name} maxLength={255} placeholder="Enter topic name"
                    aria-label={`Topic ${index + 1}`} disabled={busy}
                    onChange={event => setRows(old => old.map(item => item.key === row.key ? { ...item, topic_name: event.target.value } : item))} />
                  <button type="button" aria-label={`Remove topic ${index + 1}`} disabled={busy}
                    onClick={() => setRows(old => old.filter(item => item.key !== row.key))}>×</button>
                </section>
              ))}
            </div>
            <button id="MemoryLoop_addsubject_btn2" type="button" disabled={busy} onClick={addRow}>+ Manually Add Topic</button>
          </div>}
        </div>
        <p id="MemoryLoop_addsubject_message" role="status">{message}</p>
        {error && <p className="ml_error" role="alert">{error}</p>}
        <div className="MemoryLoop_addsubject_container3">
          <button id="MemoryLoop_addsubject_btn3" type="button" disabled={busy} onClick={() => navigate("/subjects")}>
            {subjectId ? "Back to My Subjects" : "Cancel"}
          </button>
          <button id="MemoryLoop_addsubject_btn4" type="submit" disabled={busy}>
            {busy ? "Please wait..." : subjectId ? "Confirm Syllabus" : "Save Subject & Continue"}
          </button>
        </div>
      </form>
    </main>
  );
}
