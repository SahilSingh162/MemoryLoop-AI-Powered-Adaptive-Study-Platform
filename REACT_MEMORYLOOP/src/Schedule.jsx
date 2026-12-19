import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "./api";
import { Page, Notice, TopicChecks, useData, useAction, today } from "./LearningTools";

function Session({ task, onSave, busy }) {
  const [minutes, setMinutes] = useState(task.actual_minutes || task.planned_minutes);
  const [status, setStatus] = useState(task.completion_status === "PARTIAL" ? "PARTIAL" : "COMPLETED");
  const [understanding, setUnderstanding] = useState(task.understanding_level || "MEDIUM");
  return <form className="lt_panel lt_fields" onSubmit={e => {
    e.preventDefault();
    onSave(task.id, { actual_minutes: Number(minutes), completion_status: status, understanding_level: understanding });
  }}>
    <div><h3>{task.topic_name}</h3><p className="lt_muted">{task.subject_name} · {task.task_type} · {task.planned_minutes} min planned · {task.completion_status}</p>
      <Link to="/study-material">Read study material</Link>
    </div>
    <div className="lt_row">
      <label>Actual minutes<input type="number" min="1" max="1440" required value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
      <label>Completion<select value={status} onChange={e => setStatus(e.target.value)}><option value="COMPLETED">Completed</option><option value="PARTIAL">Partially completed</option></select></label>
      <label>Understanding<select value={understanding} onChange={e => setUnderstanding(e.target.value)}><option>LOW</option><option>MEDIUM</option><option>HIGH</option></select></label>
    </div>
    <button className="ml_primary" disabled={busy}>Save study session</button>
  </form>;
}

function SubjectTopics({ subject, selected, onChange }) {
  const topics = useData("/subjects/" + subject.id + "/topics");
  return <details open><summary>{subject.subject_name} topics</summary>
    <Notice source={topics} />
    <TopicChecks topics={topics.data || []} selected={selected} onChange={onChange} />
  </details>;
}

export default function Schedule() {
  const subjects = useData("/subjects");
  const me = useData("/me");
  const [selected, setSelected] = useState([]);
  const [topicIds, setTopicIds] = useState([]);
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState("");
  const [message, setMessage] = useState("");
  const schedule = useData("/schedule?date=" + date);
  const action = useAction();
  const available = minutes === "" ? me.data?.daily_study_minutes || 120 : minutes;

  function generate(e) {
    e.preventDefault();
    action.run(async () => {
      const result = await apiRequest("/schedule/generate", { method:"POST", body:{
        subject_ids:selected, topic_ids:topicIds, study_date:date, available_minutes:Number(available)
      }});
      setMessage(result.message + (result.unscheduled_tasks ? " — " + result.unscheduled_tasks + " tasks did not fit. Choose another day for them." : ""));
      schedule.reload();
    });
  }
  return <Page title="Study Schedule" subtitle="Plan your day and record the time you actually study.">
    <Notice source={action} />
    {message && <p className="ml_success">{message}</p>}
    <div className="lt_grid">
      <form className="lt_panel lt_fields" onSubmit={generate}>
        <h2>Plan a study day</h2>
        <Notice source={subjects} /><Notice source={me} />
        <label>Date<input type="date" required value={date} onChange={e => { setDate(e.target.value || today()); setMessage(""); }} /></label>
        <label>Available study time (minutes)<input type="number" min="1" max="1440" required value={available} onChange={e => setMinutes(e.target.value)} /></label>
        <button type="button" className="ml_secondary" disabled={action.busy || Number(available) < 1 || Number(available) > 1440} onClick={() => action.run(async () => {
          await apiRequest("/schedule/settings", {method:"PUT", body:{daily_study_minutes:Number(available)}});
          setMessage("Daily study preference saved.");
          me.reload();
        })}>Save daily preference</button>
        <h3>Select subjects</h3>
        <div className="lt_checks">{(subjects.data || []).map(s => <label key={s.id}>
          <input type="checkbox" checked={selected.includes(s.id)} onChange={e => {
            setSelected(e.target.checked ? [...selected,s.id] : selected.filter(id => id !== s.id));
            setTopicIds([]);
          }} />{s.subject_name}
        </label>)}</div>
        {!subjects.data?.length && <Link to="/subjects/new">Add a subject</Link>}
        <p className="lt_muted">Choose topics if needed. Leaving all topics unchecked means all confirmed topics in your selected subjects.</p>
        {(subjects.data || []).filter(s => selected.includes(s.id)).map(s => <SubjectTopics key={s.id} subject={s} selected={topicIds} onChange={setTopicIds} />)}
        <button className="ml_primary" disabled={action.busy || !selected.length || date < today()}>Generate schedule</button>
      </form>
      <section>
        <div className="lt_panel">
          <h2>Your plan — {date}</h2><Notice source={schedule} />
          {schedule.data && <p>{schedule.data.planned_minutes || 0} min planned · {schedule.data.remaining_minutes ?? "—"} min available</p>}
          {schedule.data?.tasks?.length === 0 && <p>No tasks scheduled for this day.</p>}
          <button className="ml_secondary" disabled={action.busy} onClick={() => action.run(async () => {
            await apiRequest("/schedule/reviews/refresh", {method:"POST"});
            setMessage("Review dates refreshed."); schedule.reload();
          })}>Refresh review dates</button>
        </div>
        {(schedule.data?.tasks || []).map(task => <Session key={task.id} task={task} busy={action.busy} onSave={(id, body) => action.run(async () => {
          await apiRequest("/schedule/tasks/" + id + "/session", {method:"PUT",body});
          setMessage("Study session saved."); schedule.reload();
        })} />)}
      </section>
    </div>
  </Page>;
}
