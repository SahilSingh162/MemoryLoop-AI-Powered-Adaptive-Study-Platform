import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "./api";
import { Page, Notice, SubjectSelect, TopicSelect, useData, useAction } from "./LearningTools";

const sections = ["definitions", "important_points", "examples", "formulas", "key_concepts", "advantages_disadvantages", "common_mistakes", "comparisons"];
const label = value => value.replaceAll("_", " ");

export default function RevisionNotes() {
  const subjects = useData("/subjects");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("QUICK");
  const [include, setInclude] = useState(sections);
  const [note, setNote] = useState(null);
  const list = useData(subject ? "/revision-notes?subject_id=" + subject : null);
  const action = useAction();
  function generate(e) {
    e.preventDefault();
    action.run(async () => {
      const response = await apiRequest("/revision-notes/generate", {method:"POST",body:{
        subject_id:Number(subject),topic_id:Number(topic),detail_level:level,included_sections:include
      }});
      setNote(response.note); list.reload();
    });
  }
  return <Page title="Revision Notes" subtitle="Turn your study material into concise revision notes.">
    <Notice source={action} />
    <div className="lt_grid">
      <form className="lt_panel lt_fields" onSubmit={generate}>
        <SubjectSelect subjects={subjects} value={subject} onChange={value => {setSubject(value);setTopic("");setNote(null);}} />
        <Notice source={list} />
        <TopicSelect topics={list.data?.topics || []} value={topic} onChange={setTopic} />
        {subject && <Link to={"/study-material/" + subject}>Prepare study material</Link>}
        <label>Detail level<select value={level} onChange={e => setLevel(e.target.value)}><option value="QUICK">Quick</option><option value="DETAILED">Detailed</option><option value="EXAM">Exam preparation</option></select></label>
        <h3>Include in notes</h3>
        <div className="lt_checks">{sections.map(s => <label key={s}><input type="checkbox" checked={include.includes(s)} onChange={e => setInclude(e.target.checked ? [...include,s] : include.filter(x => x !== s))}/>{label(s)}</label>)}</div>
        <button className="ml_primary" disabled={action.busy || !topic || !include.length}>Generate notes</button>
      </form>
      <section>
        <div className="lt_panel">
          <h2>Saved notes</h2>
          {!(list.data?.saved_notes || []).length && <p>No saved notes for this subject yet.</p>}
          {(list.data?.saved_notes || []).map(n => <div className="lt_item" key={n.note_id}><div>{n.topic_name}<p>{n.detail_level}</p></div><button className="ml_secondary" disabled={action.busy} onClick={() => action.run(async () => setNote(await apiRequest("/revision-notes/" + n.note_id)))}>Open</button></div>)}
        </div>
        {note && <article className="lt_panel lt_result"><h2>{note.topic_name}</h2>{(note.sections || []).map(s => <section key={s.section_type}><h3>{label(s.section_type)}</h3><ul>{s.points.map((point,i) => <li key={i}>{point}</li>)}</ul></section>)}</article>}
      </section>
    </div>
  </Page>;
}
