import {Selection} from '../components/Selection.jsx';
import Library from '../learning/Library.jsx';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Download, Sparkles, SlidersHorizontal, BrainCircuit, ChartNoAxesColumnIncreasing } from 'lucide-react';
import { currentOwner } from '../utils/identity.js';
import { answerPreferences, surveyExamples, improvementProposals, readMind, remember, resetMind, semanticRequest, updateMind } from '../services/intelligence.js';
import { useAuth } from '../context/authContextValue.js';
import { Motion } from '../components/Motion.jsx';
import '../styles/account.css';

const switches = [
  ['enabled','Personal memory','Use saved scans, answers and notes for context. Relevant excerpts may go to Gemini. Avoid sensitive details.'],
  ['learn','Learn from usage','Remember recent explanation choices, rank camera suggestions and measure response times.'],
  ['vision','Camera suggestions','Suggest actions for recognized objects.'],
];

export default function IntelligencePage(){
  const { user } = useAuth();
  return <Center key={currentOwner()} owner={currentOwner()} guest={!user} cloud={Boolean(user && !user.isLocal)}/>;
}

function Center({owner,guest,cloud}){
  const [state,setState] = useState(readMind);
  const {state:route} = useLocation();
  const [draft,setDraft] = useState(()=>({title:route?.subject?.slice(0,100)||'',text:''}));
  const [style,setStyle] = useState(()=>loadUserPreferences().explanationStyle);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  function change(fn) {
    if (currentOwner()!==owner) return;
    try { setState(updateMind(fn)); setError(''); }
    catch { setError('Could not save changes. Check browser storage.'); }
  }
  async function index(item) {
    setBusy(true);
    try {
      if (item) {
        await semanticRequest({action:'index',id:item.id,text:item.title+' — '+item.text,days:state.days});
        change(s=>{
          const note=s.items.find(row=>row.id===item.id);
          if (note) note.indexed=true;
          s.semantic=true;
          s.hasIndex=true;
        });
      } else {
        await semanticRequest({action:'clear'});
        change(s=>{
          s.semantic=false;
          s.hasIndex=false;
          s.items.forEach(row=>delete row.indexed);
        });
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const {stats,items,answers} = state;
  const effective=answerPreferences(state,style);
  const ratings = answers.map(a=>a.rating).filter(Boolean);
  const votes = answers.filter(a=>a.answer==='yes'||a.answer==='no');
  function download(){
    const url = URL.createObjectURL(new Blob([JSON.stringify(readMind(),null,2)],{type:'application/json'}));
    const link = document.createElement('a');
    link.href=url;
    link.download='luminous-intelligence.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <Motion effect="settings" className="account-page prism-settings mind">
    <header className="account-header">
      <Link to="/settings" className="account-icon" aria-label="Settings"><ArrowLeft/></Link>
      <h1>Intelligence Center</h1>
    </header>
    <section className="account-glass mind-checkin">
      <label className="mind-switch">
        <span>Scan feedback<small>One question after every two successful scans</small></span>
        <input type="checkbox" role="switch" checked={state.surveys} onChange={e=>change(s=>{s.surveys=e.target.checked;})}/>
      </label>
      {state.surveys && <>
        <div className="mind-meter" aria-hidden="true"><i className={state.scanProgress?'filled':''}/><i/></div>
        <strong>{state.scanProgress?'Next question after 1 more scan':'Next question after 2 scans'}</strong>
        <details><summary>What will I be asked?</summary>
          <small>Questions can vary by scan. Examples include</small>
          <ul>{surveyExamples.map(q=><li key={q}>{q}</li>)}</ul>
          <small>Answers stay in this browser. Report an issue twice to help adjust future answers. You can disable automatic changes below.</small>
        </details>
      </>}
      <label className="mind-switch">
        <span>Adapt answers automatically<small>Use repeated reports from your last five surveys. Manual preferences take priority.</small></span>
        <input type="checkbox" role="switch" checked={state.adaptive} onChange={e=>change(s=>{s.adaptive=e.target.checked;})}/>
      </label>
      {state.adaptive && <small role="status">Reasoning: {effective.reasoning} · Explanation: {effective.style}</small>}
      {improvementProposals(answers.slice(0,5)).filter(t=>![effective.reasoning,effective.style].includes(t.value)).map(({issue,count,label,value})=>
        <div className="mind-tip" key={issue}><small>{issue} · reported {count} times</small>
          <button className="btn" disabled={state.reasoning===value || style===value} onClick={()=>{
            if (value==='verification' || value==='fast') change(s=>{s.reasoning=value;});
            else {
              saveUserPreferences({explanationStyle:value});
              setStyle(loadUserPreferences().explanationStyle);
            }
          }}>{label}{(state.reasoning===value || style===value) && ' (active)'}</button>
        </div>)}
    </section>
    <section className="account-glass">
      <h2><Sparkles className="feature-icon"/> Answer preferences</h2>
      <div className="choice-field">Scan and chat reasoning
        <Selection label={'Scan and chat reasoning'} value={state.reasoning} onChange={nextValue=>change(s=>{s.reasoning=nextValue;})}
          options={Object.entries({auto:'Adaptive',instant:'Instant',fast:'Fast',balanced:'Balanced',deep:'Deep Think',research:'Research',verification:'Verification'}).map(([value,label])=>({value,label}))}/>
      </div>
      <small>{{auto:'Adjusts effort to fit each request.',instant:'Quickly identifies the main subject.',fast:'Prioritizes speed and concise answers.',balanced:'Balances detail and response time.',deep:'Works through complex questions in more depth.',research:'Can use Google Search to check current information.',verification:'Checks claims against evidence and flags uncertainty.'}[state.reasoning]}</small>
      <Link to="/settings/personal">Interests and explanation style →</Link>
    </section>
    <section className="account-glass">
      <h2><SlidersHorizontal className="feature-icon" data-tone="blue"/> Personalization</h2>
      {switches.map(([key,title,help])=><label className="mind-switch" key={key}>
        <span>{title}<small>{help}</small></span>
        <input type="checkbox" role="switch" checked={state[key]} onChange={e=>change(s=>{
          s[key]=e.target.checked;
        })}/>
      </label>)}
      <small>{guest?'Guest data lasts for this tab.':'Saved on this browser under your ID.'} Disabling stops future use. Reset removes stored data.</small>
      <div className="choice-field">Keep notes and feedback
        <Selection label={'Keep notes and feedback'} value={state.days} onChange={nextValue=>change(s=>{s.days=Number(nextValue);})}
          options={[7,30,90].map(value=>({value,label:value+' days'}))}/>
      </div>
    </section>
    {error && <p role="alert">{error}</p>}
    <section className="account-glass">
      <h2><BrainCircuit className="feature-icon" data-tone="purple"/> Memory · {items.length}</h2>
      <small>Corrections replace earlier notes on the same subject. They are personal guidance and have not been independently verified.</small>
      {state.enabled && <form onSubmit={e=>{
        e.preventDefault();
        change(s=>remember(s,'correction',draft.title,draft.text));
        setDraft({title:'',text:''});
      }}>
        <input className="input-field" aria-label="Subject" placeholder="Object or topic" required maxLength={100} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
        <textarea className="input-field" aria-label="Correction" placeholder="What should Luminous remember?" required maxLength={210} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/>
        <button className="btn btn-primary" disabled={!draft.title.trim()||!draft.text.trim()}>Save correction</button>
      </form>}
      {cloud && <>
        <small>Indexing sends the selected note to Gemini and saves its vector in Supabase. When local matching misses, Gemini embeds your query to search these vectors. Edits and deletions stop matching immediately. Clear the index to remove all vectors.</small>
        {state.hasIndex && <label className="mind-switch">Semantic matching
          <input type="checkbox" disabled={!state.enabled} checked={state.enabled && state.semantic} onChange={e=>change(s=>{s.semantic=e.target.checked;})}/>
        </label>}
        <button className="btn" disabled={busy} onClick={()=>index(null)}>Clear cloud index</button>
      </>}
      {items.map(item=><details key={item.id}>
        <summary>{item.title}</summary>
        <small>{item.kind} · {new Date(item.time).toLocaleDateString()}</small>
        {cloud && state.enabled && <button type="button" className="btn" disabled={busy || item.indexed} onClick={()=>index(item)}>{item.indexed?"Indexed":"Index this note"}</button>}
        <form onSubmit={e=>{
          e.preventDefault();
          const text = new FormData(e.currentTarget).get('text');
          change(s=>remember(s,'correction',item.title,text));
        }}>
          <textarea className="input-field" aria-label="Memory text" disabled={!state.enabled} name="text" maxLength={210} defaultValue={item.text} required/>
          <div>{state.enabled && <button className="btn" type="submit">Update</button>}
            <button className="btn" type="button" onClick={()=>change(s=>{s.items=s.items.filter(row=>row.id!==item.id);})}>Delete</button></div>
        </form>
      </details>)}
    </section>
    <section className="account-glass">
      <h2><ChartNoAxesColumnIncreasing className="feature-icon" data-tone="green"/> Learning activity</h2>
      <small>{state.learn?'Tracking scan and chat requests on this device.':'Usage tracking is off. Feedback works independently.'}</small>
      <div className="mind-data">
        <span>Completed <b>{stats.success}</b></span><span>Failed <b>{stats.failed}</b></span>
        <span>Mean duration <b>{stats.success?Math.round(stats.ms/stats.success)+' ms':'—'}</b></span>
        <span>Reported tokens <b>{stats.success?stats.tokens:'—'}</b></span>
        <span>With memories <b>{stats.hits}</b></span><span>Yes responses <b>{votes.length?votes.filter(a=>a.answer==='yes').length+' / '+votes.length:'—'}</b></span>
      </div>
      {ratings.length>0 && <p>Average rating · {(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1)} / 5</p>}
      <details><summary>Saved feedback ({answers.length})</summary>
      {answers.map(row=><details key={row.time}><summary>{row.question}</summary><p>{row.answer} {row.rating?row.rating+"/5":""} {row.detail}</p><small>{row.issues?.join(", ")}</small>
        <button className="btn" onClick={()=>change(s=>{s.answers=s.answers.filter(a=>a.time!==row.time);})}>Delete</button>
      </details>)}
      </details>
      <button className="btn" onClick={download}><Download size={16}/> Export data</button>
      <button className="btn" disabled={busy} onClick={async()=>{
        if(window.confirm('Delete local bookmarks, practice progress, memories, feedback, usage statistics and Intelligence Center preferences?')){
          if (state.hasIndex) {
            try { await semanticRequest({action:'clear'}); }
            catch { setError('Could not clear the cloud index. Local data was reset. Retry Clear cloud index.'); }
          }
          if (currentOwner()!==owner) return;
          setState(resetMind());setDraft({title:'',text:''});
        }
      }}>Reset personalization</button>
    </section>
    <Library {...{state,change}}/>
  </Motion>;
}
