import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "./api";
import { Page, Notice, SubjectSelect, TopicSelect, useData, useAction, percent } from "./LearningTools";

export default function Flashcards() {
  const subjects = useData("/subjects");
  const [subject,setSubject] = useState("");
  const [topic,setTopic] = useState("");
  const [count,setCount] = useState(10);
  const [deck,setDeck] = useState(null);
  const [index,setIndex] = useState(0);
  const [revealed,setRevealed] = useState(false);
  const notes = useData(subject ? "/revision-notes?subject_id=" + subject : null);
  const decks = useData(subject ? "/flashcards/decks?subject_id=" + subject : null);
  const action = useAction();
  const card = deck?.cards?.[index];

  function open(value) { setDeck(value);setIndex(0);setRevealed(false); }
  function move(value) { setIndex(value);setRevealed(false); }
  function generate(e) {
    e.preventDefault();
    action.run(async () => {
      const response = await apiRequest("/flashcards/generate", {method:"POST",body:{
        subject_id:Number(subject),topic_id:Number(topic),card_count:Number(count)
      }});
      open(response.deck);decks.reload();
    });
  }
  function review(remembered) {
    action.run(async () => {
      await apiRequest("/flashcards/cards/" + card.card_id + "/review", {method:"POST",body:{remembered}});
      setDeck(await apiRequest("/flashcards/decks/" + deck.deck_id));
      decks.reload();
      if (index < deck.cards.length - 1) move(index + 1);
    });
  }
  return <Page title="Flashcards" subtitle="Recall the answer before turning over the card.">
    <Notice source={action}/>
    <div className="lt_grid">
      <form className="lt_panel lt_fields" onSubmit={generate}>
        <SubjectSelect subjects={subjects} value={subject} onChange={value => {setSubject(value);setTopic("");open(null);}} />
        <Notice source={notes}/>
        <TopicSelect topics={notes.data?.topics || []} value={topic} onChange={setTopic}/>
        {subject && <Link to={"/study-material/" + subject}>Prepare study material</Link>}
        <label>Number of cards<input type="number" min="1" max="50" required value={count} onChange={e=>setCount(e.target.value)}/></label>
        <button className="ml_primary" disabled={action.busy || !topic}>Generate flashcards</button>
      </form>
      <section>
        <div className="lt_panel"><h2>Saved decks</h2><Notice source={decks}/>
          {!(decks.data?.decks || []).length && <p>No saved decks yet.</p>}
          {(decks.data?.decks || []).map(d => <div className="lt_item" key={d.deck_id}><div>{d.deck_name}<p>{d.total_cards} cards · Recall {percent(d.recall_percentage)}</p></div>
            <button className="ml_secondary" disabled={action.busy} onClick={() => action.run(async () => open(await apiRequest("/flashcards/decks/" + d.deck_id)))}>Open</button></div>)}
        </div>
        {card && <div className="lt_panel">
          <h2>{deck.deck_name}</h2><p>Card {index + 1} of {deck.cards.length} · {deck.reviewed_cards} reviewed</p>
          <div className="lt_card"><small>{revealed ? "Answer" : card.card_type?.replaceAll("_"," ")}</small><p>{revealed ? card.answer : card.question}</p></div>
          <div className="lt_row"><button className="ml_secondary" disabled={action.busy || index === 0} onClick={() => move(index-1)}>Previous</button><button className="ml_primary" disabled={action.busy} onClick={()=>setRevealed(!revealed)}>{revealed ? "Show question" : "Reveal answer"}</button><button className="ml_secondary" disabled={action.busy || index === deck.cards.length-1} onClick={()=>move(index+1)}>Next</button></div>
          {revealed && <div className="lt_row" style={{marginTop:14}}><button className="ml_primary" disabled={action.busy} onClick={()=>review(true)}>Remembered</button><button className="ml_secondary" disabled={action.busy} onClick={()=>review(false)}>Review again</button></div>}
          {card.remembered != null && <p className="lt_muted">Last recall: {card.remembered ? "Remembered" : "Needs revision"}</p>}
        </div>}
      </section>
    </div>
  </Page>;
}
