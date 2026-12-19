import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "./api";

export function useData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    setData(null);
    setError("");
    if (!path) return;
    const controller = new AbortController();
    apiRequest(path, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [path, version]);
  return { data, error, loading: Boolean(path && !data && !error), reload: () => setVersion(v => v + 1) };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(work) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await work(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return { busy, error, run };
}

export function Notice({ source }) {
  return <>
    {source.error && <p role="alert" className="ml_error">{source.error} {source.reload && <button type="button" className="ml_secondary" onClick={source.reload}>Retry</button>}</p>}
    {source.loading && <p role="status">Loading…</p>}
    {source.busy && <p role="status">Please wait…</p>}
  </>;
}

export function Page({ title, subtitle, children }) {
  return <main className="lt_page">
    <header className="lt_header">
      <div><h1>{title}</h1><p>{subtitle}</p></div>
      <Link className="ml_secondary" to="/home">Home</Link>
    </header>
    {children}
  </main>;
}

export function SubjectSelect({ value, onChange, subjects, optional = false }) {
  return <>
    <Notice source={subjects} />
    <label>Subject
      <select value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{optional ? "Enter a custom subject" : "Select a subject"}</option>
        {(subjects.data || []).map(s => <option key={s.id} value={s.id}>{s.subject_name}</option>)}
      </select>
    </label>
    {subjects.data?.length === 0 && <p>No subjects yet. <Link to="/subjects/new">Add a subject</Link></p>}
  </>;
}

export function TopicChecks({ topics = [], selected, onChange }) {
  return <div className="lt_checks">
    {topics.filter(t => t.is_confirmed !== false).map(t => {
      const id = t.id ?? t.topic_id;
      return <label key={id}><input type="checkbox" checked={selected.includes(id)} onChange={e =>
        onChange(e.target.checked ? [...selected, id] : selected.filter(x => x !== id))} /> {t.topic_name}</label>;
    })}
  </div>;
}

export function TopicSelect({ topics, value, onChange }) {
  return <label>Topic
    <select value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Select a topic</option>
      {topics.map(t => <option key={t.topic_id} value={t.topic_id} disabled={!t.study_material_ready}>{t.topic_name}{!t.study_material_ready ? " (material not ready)" : ""}</option>)}
    </select>
  </label>;
}

export function Difficulty({ value, onChange }) {
  return <label>Difficulty<select value={value} onChange={e => onChange(e.target.value)}>
    <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
  </select></label>;
}

export function today() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function percent(value) {
  return value == null ? "Not tested" : Number(value).toFixed(1) + "%";
}
