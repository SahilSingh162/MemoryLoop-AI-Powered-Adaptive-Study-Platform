import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "./api";
import "./studyMaterial.css";

export default function StudyMaterial() {
  const { subjectId } = useParams();
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest("/subjects", { signal: controller.signal })
      .then(setSubjects)
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  const selected = subjects.find(subject => String(subject.id) === subjectId);

  return (
    <main className="MemoryLoop_material_parent0">
      <div className="ml_subject_actions">
        <Link className="ml_secondary" to="/home">Home</Link>
        <Link className="ml_secondary" to="/subjects">My Subjects</Link>
      </div>
      <div className="MemoryLoop_material_container1">
        <h1 id="MemoryLoop_material_heading1">Study Materials</h1>
        <p id="MemoryLoop_material_para1">Choose a subject and learn one topic at a time.</p>
        <select id="MemoryLoop_material_select1" aria-label="Select subject"
                value={selected ? subjectId : ""} disabled={loading || Boolean(error)}
                onChange={e => navigate(e.target.value ? "/study-material/" + e.target.value : "/study-material")}>
          <option value="">Select Subject</option>
          {subjects.map(subject => (
            <option key={subject.id} value={subject.id}>{subject.subject_name}</option>
          ))}
        </select>
      </div>
      {loading && <p role="status">Loading subjects...</p>}
      {error && <p className="ml_error" role="alert">{error} <button className="ml_secondary" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
      {!loading && !error && !subjects.length && (
        <p>Add your first subject to start studying. <Link to="/subjects/new">Add Subject</Link></p>
      )}
      {!loading && !error && subjects.length > 0 && !selected && (
        <div className="ml_reader_empty">
          <img src="/ML_img/img3.png" alt="" />
          <h2>Select a subject to begin</h2>
          {subjectId && <p>This subject is unavailable. Choose another subject.</p>}
          <p>Generate structured learning material or open previously saved content.</p>
        </div>
      )}
      {!loading && !error && selected && <SubjectReader key={selected.id} subject={selected} />}
    </main>
  );
}

function SubjectReader({ subject }) {
  const path = "/subjects/" + subject.id;
  const [topics, setTopics] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [topicId, setTopicId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setLoading(true);
    setLoadError("");
    Promise.all([apiRequest(path + "/topics", options), apiRequest(path + "/materials", options)])
      .then(([topicList, pdfList]) => {
        setTopics(topicList);
        setMaterials(pdfList);
        setTopicId(String(topicList[0]?.id || ""));
      })
      .catch(err => { if (!controller.signal.aborted) setLoadError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, retry]);

  const confirmed = topics.length > 0 && topics.every(topic => topic.is_confirmed);
  const selected = topics.find(topic => String(topic.id) === topicId);

  return (
    <>
      <div className="ml_subject_actions">
        <h2>{subject.subject_name}</h2>
        <Link className="ml_secondary" to={path + "/setup"}>Manage Topics &amp; PDFs</Link>
      </div>
      {subject.description && <p>{subject.description}</p>}
      {loading && <p role="status">Loading your study material...</p>}
      {loadError && <p className="ml_error" role="alert">{loadError} <button className="ml_secondary" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
      {!loading && !loadError && !confirmed && (
        <p className="ml_reader_panel">
          Add topics and confirm your syllabus before generating study material.{" "}
          <Link to={path + "/setup"}>Review topics</Link>
        </p>
      )}
      {!loading && !loadError && confirmed && (
        <div className="ml_reader_grid">
          <aside className="ml_reader_panel">
            <h2>Topics <span className="ml_reader_count">{topics.length}</span></h2>
            <div className="ml_reader_topics">
              {topics.map(topic => (
                <button key={topic.id} type="button" className="ml_reader_topic"
                        aria-pressed={String(topic.id) === topicId}
                        onClick={() => setTopicId(String(topic.id))}>{topic.topic_name}</button>
              ))}
            </div>
          </aside>
          {selected && <TopicContent key={selected.id} path={path} topic={selected} />}
        </div>
      )}
      {!loading && !loadError && <SourceMaterials path={path} materials={materials} />}
    </>
  );
}

function TopicContent({ path, topic }) {
  const contentPath = path + "/topics/" + topic.id + "/content";
  const [content, setContent] = useState(null);
  const [needsGeneration, setNeedsGeneration] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    setContent(null);
    setNeedsGeneration(false);
    apiRequest(contentPath, { signal: controller.signal })
      .then(setContent)
      .catch(err => {
        if (controller.signal.aborted) return;
        if (err.status === 409 && err.message === "Generate or update study content first") {
          setNeedsGeneration(true);
        } else {
          setError(err.message);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [contentPath, retry]);

  async function generate() {
    if (busy || !needsGeneration) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(contentPath + "/generate", { method: "POST" });
      setContent(result.topic);
      setNeedsGeneration(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="ml_reader_panel">
      <h2>{topic.topic_name}</h2>
      {busy && <p role="status">Loading study material. Please wait...</p>}
      {error && <p className="ml_error" role="alert">{error}</p>}
      {!busy && error && !needsGeneration && <button className="ml_secondary" onClick={() => setRetry(n => n + 1)}>Retry loading</button>}
      {!busy && needsGeneration && (
        <>
          <p>Study material for this topic is missing or needs updating.</p>
          <button className="ml_primary" onClick={generate}>Generate Study Material</button>
        </>
      )}
      {content && (
        <>
          <p className="ml_success">{content.content_source === "UPLOADED" ? "Based on your uploaded material" : "AI-generated study material"}</p>
          <div className="ml_study_text">{content.study_content}</div>
        </>
      )}
    </article>
  );
}

function SourceMaterials({ path, materials }) {
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function viewPdf(id) {
    if (busy) return;
    setBusy(true);
    setError("");
    setOpen(null);
    try {
      setOpen(await apiRequest(path + "/materials/" + id));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="MemoryLoop_material_container4">
      <h2 id="MemoryLoop_material_heading5">Original Study Materials</h2>
      {!materials.length && <p>No PDFs uploaded. Material can be generated from your confirmed topic names.</p>}
      {materials.map(material => (
        <div className="MemoryLoop_material_file" key={material.id}>
          <div className="MemoryLoop_material_pdf">PDF</div>
          <section className="MemoryLoop_material_fileinfo"><h3>{material.file_name}</h3></section>
          <button className="MemoryLoop_material_viewbtn" disabled={busy} onClick={() => viewPdf(material.id)}>View text</button>
        </div>
      ))}
      {busy && <p role="status">Loading extracted text...</p>}
      {error && <p role="alert" className="ml_error">{error}</p>}
      {open && (
        <article className="ml_reader_panel">
          <div className="ml_subject_actions">
            <h2>{open.file_name}</h2>
            <button className="ml_secondary" onClick={() => setOpen(null)}>Close</button>
          </div>
          <div className="ml_study_text ml_original_text">{open.extracted_text || "No readable text found."}</div>
        </article>
      )}
    </section>
  );
}
