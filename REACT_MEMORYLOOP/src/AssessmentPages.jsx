import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "./api";
import { Page, Notice, SubjectSelect, TopicChecks, Difficulty, useData, useAction, percent } from "./LearningTools";

const emptySection = name => ({section_name:name, question_type:"MCQ",question_count:5,marks_per_question:1});

function Result({ result }) {
  return <div className="lt_panel lt_result">
    <h2>Results</h2>
    <div className="lt_stats">
      <div className="lt_stat">Score<strong>{percent(result.score_percentage)}</strong></div>
      <div className="lt_stat">Marks<strong>{result.marks_obtained} / {result.total_marks}</strong></div>
      <div className="lt_stat">Correct<strong>{result.correct_count}</strong></div>
      <div className="lt_stat">Unanswered<strong>{result.unanswered_count}</strong></div>
    </div>
    {result.negative_marks_deducted != null && <p>Negative marks deducted: {result.negative_marks_deducted}</p>}
    {(result.questions || []).map((q,i) => <article className="lt_panel" key={q.id ?? q.question_id}>
      <h3>{i+1}. {q.question_text}</h3>
      <p>Your answer: {q.student_answer || "Unanswered"}</p>
      <p>Correct answer: {q.correct_answer}</p>
      <p>Marks: {q.marks_obtained} / {q.marks}</p>
      {q.explanation && <p>{q.explanation}</p>}
      {q.evaluation_feedback && <p>{q.evaluation_feedback}</p>}
    </article>)}
    <Link className="ml_primary" to="/performance">View performance</Link>
  </div>;
}

function Attempt({ paper, attempt, base, onExit }) {
  const draftKey = "memoryloop_draft_" + base + "_" + attempt.attempt_id;
  const path = base + "/attempts/" + attempt.attempt_id;
  const questions = paper.questions || paper.sections.flatMap(section =>
    section.questions.map(q => ({...q,section_name:section.section_name})));
  const [answers,setAnswers] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(draftKey) || "{}"); }
    catch { return {}; }
  });
  const [index,setIndex] = useState(0);
  const [remaining,setRemaining] = useState(attempt.remaining_seconds ?? null);
  const deadline = useRef(attempt.remaining_seconds == null ? null : Date.now() + attempt.remaining_seconds * 1000);
  const [result,setResult] = useState(attempt.result || null);
  const [locked,setLocked] = useState(attempt.status === "AWAITING_EVALUATION" || attempt.status === "EXPIRED");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const sending = useRef(false);
  const autoSubmitted = useRef(false);
  const question = questions[index];
  const questionId = question?.id ?? question?.question_id;

  function change(value) {
    const next = {...answers,[questionId]:value};
    setAnswers(next);
    sessionStorage.setItem(draftKey,JSON.stringify(next));
  }

  async function submit() {
    if (sending.current || result) return;
    sending.current = true;
    setBusy(true);setLocked(true);setError("");
    try {
      const data = await apiRequest(path + "/submit",{method:"POST",body:{answers:
        Object.entries(answers).map(([id,answer]) => ({question_id:Number(id),answer}))
      }});
      setResult(data.result);
      sessionStorage.removeItem(draftKey);
    } catch(e) {
      setError(e.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (deadline.current == null || locked || result) return;
    const timer = setInterval(() => setRemaining(Math.max(0,Math.ceil((deadline.current-Date.now())/1000))),250);
    return () => clearInterval(timer);
  },[locked,result]);

  useEffect(() => {
    if (remaining === 0 && !locked && !result && !autoSubmitted.current) {
      autoSubmitted.current = true;
      submit();
    }
  },[remaining,locked,result]);

  if (result) return <><button className="ml_secondary" onClick={onExit}>Back to saved papers</button><Result result={result}/></>;
  return <section className="lt_panel">
    <div className="lt_row"><h2>{paper.title}</h2>{remaining !== null && <strong>Time left: {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2,"0")}</strong>}</div>
    {error && <p role="alert" className="ml_error">{error}</p>}
    {busy && <p role="status">Evaluating answers. Please wait…</p>}
    {attempt.status === "EXPIRED" ? <p>This attempt has expired.</p> : locked ? <>
      <p>Answers are locked after submission. If grading failed, retry using the same answers.</p>
      <button className="ml_primary" disabled={busy} onClick={submit}>Retry grading</button>
      {error && <button className="ml_secondary" disabled={busy} onClick={async () => {
        try { const data = await apiRequest(path); if (data.result || data.score_percentage != null) {setResult(data.result || data);sessionStorage.removeItem(draftKey);} else setError("Evaluation not yet complete."); }
        catch(e) {setError(e.message);}
      }}>Check result</button>}
    </> : question && <>
      <p className="lt_muted">Question {index+1} of {questions.length} · {question.marks} marks {question.section_name && " · " + question.section_name}</p>
      <h3>{question.question_text}</h3>
      {question.question_type === "MCQ" ? (question.options || []).map((option,i) => <label className="lt_option" key={i}>
        <input type="radio" name={"question_" + questionId} value={option} checked={answers[questionId] === option} onChange={() => change(option)}/>{option}
      </label>) : <textarea maxLength={4000} placeholder="Write your answer" value={answers[questionId] || ""} onChange={e=>change(e.target.value)}/>}
      <button className="ml_secondary" onClick={()=>change("")}>Clear answer</button>
      <div className="lt_row" style={{marginTop:16}}>
        <button className="ml_secondary" disabled={index===0} onClick={()=>setIndex(index-1)}>Previous</button>
        <button className="ml_secondary" disabled={index===questions.length-1} onClick={()=>setIndex(index+1)}>Next</button>
        <button className="ml_primary" disabled={busy} onClick={()=>{if(window.confirm("Submit this attempt for grading?")) submit();}}>Submit answers</button>
      </div>
      <p className="lt_muted">{questions.filter(q => (answers[q.id ?? q.question_id] || "").trim()).length} of {questions.length} answered</p>
    </>}
    <button className="ml_secondary" disabled={busy} onClick={onExit} style={{marginTop:14}}>Back to saved papers</button>
  </section>;
}

function AssessmentPage({ mock }) {
  const base = mock ? "/mock-exams" : "/quizzes";
  const subjects = useData("/subjects");
  const [subject,setSubject] = useState("");
  const [custom,setCustom] = useState("");
  const [topicIds,setTopicIds] = useState([]);
  const [difficulty,setDifficulty] = useState("MEDIUM");
  const [type,setType] = useState("MCQ");
  const [count,setCount] = useState(5);
  const [examName,setExamName] = useState("");
  const [duration,setDuration] = useState(60);
  const [negative,setNegative] = useState(0);
  const [sections,setSections] = useState([emptySection("Section A")]);
  const [paper,setPaper] = useState(null);
  const [attempt,setAttempt] = useState(null);
  const [message,setMessage] = useState("");
  const topics = useData(subject ? "/subjects/" + subject + "/topics" : null);
  const list = useData(base);
  const action = useAction();
  const saved = mock ? list.data?.exams || [] : list.data || [];
  const paperId = paper?.id ?? paper?.exam_id;
  const total = mock ? sections.reduce((sum,s)=>sum+Number(s.question_count),0) : Number(count);

  function updateSection(index,key,value) {
    setSections(sections.map((s,i)=>i===index?{...s,[key]:value}:s));
  }

  function generate(e) {
    e.preventDefault();
    action.run(async () => {
      const body = {
        subject_id:subject ? Number(subject) : null,
        topic_ids:topicIds,difficulty
      };
      if (mock) Object.assign(body,{exam_name:examName, duration_minutes:Number(duration),negative_marks:Number(negative),sections:sections.map(s=>({...s,question_count:Number(s.question_count),marks_per_question:Number(s.marks_per_question)}))});
      else Object.assign(body,{custom_subject_name:subject ? null : custom.trim(),question_type:type,question_count:Number(count)});
      const response = await apiRequest(base + "/generate",{method:"POST",body});
      setPaper(mock ? response.exam : response.quiz);setAttempt(null);setMessage(response.message);
      list.reload();
    });
  }

  function start() {
    action.run(async () => {
      setAttempt(await apiRequest(base + "/" + paperId + "/attempts",{method:"POST"}));
    });
  }

  return <Page title={mock ? "Mock Exams" : "AI Quizzes"} subtitle={mock ? "Enter your examination pattern and attempt a timed paper." : "Generate practice questions and test your understanding."}>
    <Notice source={action}/>
    {message && <p className="ml_success">{message}</p>}
    {attempt && paper ? <Attempt key={base + attempt.attempt_id} paper={paper} attempt={attempt} base={base + "/" + paperId} onExit={()=>{setAttempt(null);setPaper(null);list.reload();}}/> :
    <div className="lt_grid">
      <form className="lt_panel lt_fields" onSubmit={generate}>
        <SubjectSelect subjects={subjects} value={subject} optional={!mock} onChange={value=>{setSubject(value);setTopicIds([]);}}/>
        {!subject && !mock && <label>Custom subject<input value={custom} required maxLength={150} onChange={e=>setCustom(e.target.value)} placeholder="e.g. Data Structures"/></label>}
        {subject && <><Notice source={topics}/><h3>Select confirmed topics</h3>
          <TopicChecks topics={topics.data || []} selected={topicIds} onChange={setTopicIds}/>
          <Link to={"/study-material/" + subject}>Prepare study material</Link>
        </>}
        <Difficulty value={difficulty} onChange={setDifficulty}/>
        {mock ? <>
          <label>Examination name (optional)<input value={examName} maxLength={150} onChange={e=>setExamName(e.target.value)} placeholder="University semester examination"/></label>
          <div className="lt_row">
            <label>Duration (minutes)<input type="number" required min="1" max="480" value={duration} onChange={e=>setDuration(e.target.value)}/></label>
            <label>Negative marks per wrong MCQ<input type="number" required min="0" max="100" step="0.01" value={negative} onChange={e=>setNegative(e.target.value)}/></label>
          </div>
          <h3>Exam pattern</h3>
          {sections.map((s,i)=><div className="lt_panel lt_fields" key={i}>
            <label>Section name<input required maxLength={50} value={s.section_name} onChange={e=>updateSection(i,"section_name",e.target.value)}/></label>
            <label>Question type<select value={s.question_type} onChange={e=>updateSection(i,"question_type",e.target.value)}><option value="MCQ">Multiple choice</option><option value="SHORT_ANSWER">Short answer</option><option value="LONG_ANSWER">Long answer</option></select></label>
            <div className="lt_row"><label>Questions<input type="number" required min="1" max="40" value={s.question_count} onChange={e=>updateSection(i,"question_count",e.target.value)}/></label><label>Marks each<input type="number" required min=".01" max="100" step=".01" value={s.marks_per_question} onChange={e=>updateSection(i,"marks_per_question",e.target.value)}/></label></div>
            <button type="button" className="ml_secondary" disabled={sections.length<=1} onClick={()=>setSections(sections.filter((_,n)=>n!==i))}>Remove section</button>
          </div>)}
          <button type="button" className="ml_secondary" disabled={sections.length>=6} onClick={()=>setSections([...sections,emptySection("Section "+(sections.length+1))])}>Add section</button>
          <p>{total} questions · {sections.reduce((sum,s)=>sum+Number(s.question_count)*Number(s.marks_per_question),0).toFixed(2)} marks</p>
        </> : <>
          <label>Question type<select value={type} onChange={e=>setType(e.target.value)}><option value="MCQ">Multiple choice</option><option value="SHORT_ANSWER">Short answer</option><option value="MIXED">Mixed</option></select></label>
          <label>Number of questions<input type="number" min={type==="MIXED" ? 2 : 1} max="30" required value={count} onChange={e=>setCount(e.target.value)}/></label>
        </>}
        <button className="ml_primary" disabled={action.busy || (subject ? !topicIds.length : mock || !custom.trim()) || topicIds.length>total || total>(mock?40:30)}>Generate {mock?"mock exam":"quiz"}</button>
      </form>
      <section>
        {paper && <div className="lt_panel"><h2>{paper.title}</h2><p>{paper.question_count ?? paper.total_questions} questions · {paper.total_marks} marks {mock && " · " + paper.duration_minutes + " minutes"}</p><button className="ml_primary" disabled={action.busy} onClick={start}>Start / resume attempt</button></div>}
        <div className="lt_panel"><h2>Saved {mock?"mock exams":"quizzes"}</h2><Notice source={list}/>
          {saved.length === 0 && <p>No saved papers yet.</p>}
          {saved.map(p=><div className="lt_item" key={p.id ?? p.exam_id}>
            <div>{p.title}<p>{p.question_count} questions · {p.difficulty}</p></div>
            <button className="ml_secondary" disabled={action.busy} onClick={()=>action.run(async()=>{setPaper(await apiRequest(base+"/"+(p.id??p.exam_id)));setAttempt(null);setMessage("");})}>Open</button>
          </div>)}
        </div>
      </section>
    </div>}
  </Page>;
}

export function QuizPage() { return <AssessmentPage key="quiz" mock={false}/>; }
export function MockExamPage() { return <AssessmentPage key="mock" mock/>; }
