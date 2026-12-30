import { feedback, readMind, updateMind } from '../services/intelligence.js';
import { useState } from 'react';
import { Star, ScanLine, Focus, FileText, Layers, Gauge, Pencil, Info } from 'lucide-react';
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
  return <Modal open onClose={()=>respond('skip')} title="Scan feedback" heading={<span className="survey-heading"><ScanLine/><span>Scan Feedback<small>Help us make Luminous better</small></span></span>}>
    <section className="mind-survey">
    <p>{mind.pending.question}</p>
    <div role="group" aria-label="Rate the experience">{[1,2,3,4,5].map(n=>
      <button key={n} className="survey-star" data-filled={n<=rating} aria-label={n+' stars'} aria-pressed={n===rating} onClick={()=>setRating(n===rating?0:n)}>
        <Star size={24} fill={n<=rating?'currentColor':'none'}/>
      </button>)}</div>
    <small className="survey-score" aria-live="polite">{rating?rating+" out of 5":"Tap a star to rate"}</small>
    <fieldset><legend>What could improve?</legend>
      <small>Select one or more options</small>
      <div className="survey-options">
      {[['Incorrect identification',Focus],['Too brief',FileText],['Too detailed',Layers],['Too slow',Gauge]].map(([issue,Icon])=>
        <label key={issue}><Icon size={17}/>{issue}<input type="checkbox" checked={issues.includes(issue)}
          onChange={e=>{
            const opposite = {'Too brief':'Too detailed','Too detailed':'Too brief'}[issue];
            setIssues(e.target.checked?[...issues.filter(v=>v!==opposite),issue]:issues.filter(v=>v!==issue));
          }}/></label>)}
      </div>
      <label className="survey-note"><Pencil size={16}/><textarea rows={2} placeholder="Optional feedback" aria-label="Feedback" maxLength={240} value={detail} onChange={e=>setDetail(e.target.value)}/></label>
    </fieldset>
    <small className="survey-info"><Info size={14}/> Your feedback stays in this browser.</small>
    <div role="group" aria-label="Answer">{['yes','no','skip'].map(answer=><button key={answer} className="btn" onClick={()=>respond(answer)}>{answer}</button>)}</div>
  </section></Modal>;
}
