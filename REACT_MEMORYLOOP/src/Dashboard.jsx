import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "./api";
import { Page, Notice, useData, useAction, percent } from "./LearningTools";

function Bar({ value }) {
  return <div className="lt_bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(value)||0}>
    <span style={{width:Math.min(100,Math.max(0,Number(value)||0))+"%"}}/>
  </div>;
}
function Stats({ items }) {
  return <div className="lt_stats">{items.map(([name,value])=><div className="lt_stat" key={name}>{name}<strong>{value ?? "—"}</strong></div>)}</div>;
}
function Table({ title, rows, columns }) {
  return <section className="lt_panel"><h2>{title}</h2>
    {!rows?.length ? <p>No records yet.</p> : <div className="lt_scroll"><table>
      <thead><tr>{columns.map(([label])=><th key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row,index)=><tr key={index}>{columns.map(([label,key,format])=><td key={label}>{format ? format(row[key]) : row[key] ?? "—"}</td>)}</tr>)}</tbody>
    </table></div>}
  </section>;
}
function SubjectProgress({ subjects }) {
  return <div className="lt_panel"><h2>Subject progress</h2>
    {!subjects?.length && <p>Add subjects to start tracking progress.</p>}
    {(subjects || []).map(s=><div key={s.subject_id} style={{marginBottom:20}}>
      <div className="lt_row"><strong>{s.subject_name}</strong><span className="lt_muted">{s.days_remaining} days until exam</span></div>
      <p>Exam readiness: {percent(s.exam_readiness)}</p><Bar value={s.exam_readiness}/>
      <p>{s.covered_topics} covered · {s.revised_topics} revised · {s.untested_topics} untested · {s.total_topics} total topics</p>
      <Link to={"/study-material/"+s.subject_id}>Review material</Link>
    </div>)}
  </div>;
}
function Review({ review }) {
  return <div className="lt_result">
    <p>{review.summary}</p>
    {[["Positive points","positive_points"],["Areas to improve","concerns"],["Recommended actions","recommended_actions"]].map(([label,key])=><section key={key}><h3>{label}</h3><ul>{(review[key] || []).map((p,i)=><li key={i}>{p}</li>)}</ul></section>)}
  </div>;
}
export default function Dashboard({ type }) {
  const performance=type==="performance";
  const [days,setDays]=useState(7);
  const [review,setReview]=useState(null);
  const data=useData("/dashboard/"+type+(performance?"?days="+days:""));
  const action=useAction();
  const d=data.data;
  const topicColumns=[["Subject","subject_name"],["Topic","topic_name"],["Latest score","latest_score",percent],["Next review","next_review_date"]];
  return <Page title={performance?"Performance":"Progress Dashboard"} subtitle={performance?"Understand your scores, recall and weak areas.":"Review your study activity, syllabus coverage and upcoming work."}>
    <div className="lt_row" style={{marginBottom:16}}>
      {performance && <label>Quiz history period<select value={days} onChange={e=>{setDays(Number(e.target.value));setReview(null);}}><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>}
      <button className="ml_secondary" onClick={()=>{data.reload();setReview(null);}}>Refresh statistics</button>
      <Link className="ml_secondary" to={performance?"/progress":"/performance"}>{performance?"Progress dashboard":"Performance"}</Link>
    </div>
    <Notice source={data}/>
    {d && <>
      <Stats items={performance?[
        ["Exam readiness",percent(d.exam_readiness)],["Quiz attempts",d.quiz_attempts],["Average quiz score",percent(d.average_quiz_score)],
        ["Study minutes",d.study_minutes],["Mock exam attempts",d.mock_exam_attempts],["Average mock score",percent(d.average_mock_score)],
        ["Flashcard recall",percent(d.recall_percentage)],["Current streak",d.current_streak+" days"],["Untested topics",d.untested_topics]
      ]:[
        ["Subjects",d.total_subjects],["Syllabus progress",percent(d.syllabus_progress_percentage)],["Topics covered",d.covered_topics],
        ["Topics revised",d.revised_topics],["Weekly completion",percent(d.weekly_completion_percentage)],["Weekly study minutes",d.weekly_actual_minutes],["Pending topics",d.pending_topics],["Reviews due",d.due_review_count]
      ]}/>
      <div className="lt_panel">
        <h2>AI {performance?"performance":"progress"} review</h2>
        <button className="ml_primary" disabled={action.busy} onClick={()=>action.run(async()=>{
          const response=await apiRequest("/dashboard/"+type+"/review",{method:"POST"});
          setReview(response.review);
        })}>Generate AI review</button>
        {performance && <p className="lt_muted">AI review uses the last 7 days of quiz history.</p>}
        <Notice source={action}/>
        {review && <Review review={review}/>}
      </div>
      <SubjectProgress subjects={performance?d.subject_readiness:d.subject_progress}/>
      {performance ? <>
        <Table title="Quiz score history" rows={d.quiz_history} columns={[["Date","date"],["Attempts","attempts"],["Average score","average_score",percent]]}/>
        <Table title="Weak topics" rows={d.weak_topics} columns={topicColumns}/>
        <Table title="Strong topics" rows={d.strong_topics} columns={topicColumns}/>
        <Table title="Untested topics" rows={d.untested_topic_list} columns={topicColumns}/>
      </> : <>
        <Table title="Weekly study activity" rows={d.weekly_tasks} columns={[["Date","date"],["Planned tasks","planned_tasks"],["Completed tasks","completed_tasks"],["Planned minutes","planned_minutes"],["Actual minutes","actual_minutes"]]}/>
        <Table title="Upcoming study tasks" rows={d.upcoming_tasks} columns={[["Date","study_date"],["Subject","subject_name"],["Topic","topic_name"],["Task","task_type"],["Minutes","planned_minutes"]]}/>
        <Table title="Upcoming reviews" rows={d.upcoming_reviews} columns={topicColumns}/>
        <Table title="Recently completed" rows={d.recently_completed} columns={[["Date","study_date"],["Subject","subject_name"],["Topic","topic_name"],["Minutes","actual_minutes"],["Understanding","understanding_level"]]}/>
      </>}
      <Table title="Recent mock exams" rows={d.recent_mock_exams} columns={[["Exam","title"],["Date","attempt_date"],["Score","score",percent]]}/>
    </>}
  </Page>;
}
