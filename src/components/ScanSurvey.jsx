import { feedback, readMind, updateMind } from '../services/intelligence.js';
import { useState } from 'react';
import { Star } from 'lucide-react';
import { currentOwner } from '../utils/identity.js';
import { Modal } from './Modal.jsx';
import '../styles/account.css';

export function ScanSurvey({scanId, owner}) {
  const [mind,setMind] = useState(readMind);
  const [detail,setDetail] = useState('');
  const [rating,setRating] = useState(0);
  const [issues,setIssues] = useState([]);
  if (!mind.surveys || !mind.pending || mind.pending.scanId !== scanId || owner !== currentOwner()) return null;
  function respond(answer) {
    if (owner !== currentOwner()) return;
    try {
      setMind(updateMind(s=>{
        if (s.pending?.scanId === scanId) feedback(s,answer,detail,rating,issues);
      }));
    } catch { setMind({surveys:false}); }
  }
  return <Modal open onClose={()=>respond('skip')} title="Luminous Learn">
    <section className="mind-survey">
    <p>{mind.pending.question}</p>
    <small>Your feedback stays in this browser.</small>
    <div role="group" aria-label="Rate the experience">{[1,2,3,4,5].map(n=>
      <button key={n} className="btn" aria-label={n+' stars'} aria-pressed={n===rating} onClick={()=>setRating(n===rating?0:n)}>
        <Star size={17} fill={n<=rating?'currentColor':'none'}/>
      </button>)}</div>
    <details><summary>What could improve?</summary>
      {['Incorrect identification','Too brief','Too detailed','Too slow'].map(issue=>
        <label key={issue}><input type="checkbox" checked={issues.includes(issue)}
          onChange={e=>setIssues(e.target.checked?[...issues,issue]:issues.filter(v=>v!==issue))}/> {issue}</label>)}
      <input className="input-field" placeholder="Optional feedback" aria-label="Feedback" maxLength={240} value={detail} onChange={e=>setDetail(e.target.value)}/>
    </details>
    <div role="group" aria-label="Answer">{['yes','no','skip'].map(answer=><button key={answer} className="btn" onClick={()=>respond(answer)}>{answer}</button>)}</div>
  </section></Modal>;
}
