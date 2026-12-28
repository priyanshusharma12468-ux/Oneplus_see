import {Link} from 'react-router-dom';
import {Bookmark} from 'lucide-react';
import {AdaptiveAnswer} from '../interfaces/AdaptiveAnswer.jsx';
import './learning.css';
export default function Library({state,change}){
  const {solutions=[],videos=[],progress=[],format,videoLanguage,difficulty}=state;
  return <section className="account-glass learning">
    <h2><Bookmark className="feature-icon" data-tone="blue"/> Study library</h2>
    <small>{solutions.length} answers · {videos.length} videos · {progress.filter(p=>p.status==='correct').length} correct in {progress.length} recent attempts</small>
    {state.enabled&&<small>{format||'Adaptive format'} · {difficulty||'Adaptive level'} · {videoLanguage||'Default video language'}</small>}
    {solutions.map(s=><details key={s.time}><summary>{s.collection&&<small>{s.collection} / </small>}{s.question}{s.liked&&" (Liked)"}{s.flagged&&" (Flagged)"}</summary><AdaptiveAnswer id={s.id} question={s.question} answer={s.answer} output={s.output} sources={s.sources}/>
      <Link to={'/chat?q='+encodeURIComponent(('Continue studying '+s.question+' — '+s.answer).slice(0,1500))}>Continue in chat</Link>
      <button onClick={()=>change(m=>{m.solutions=m.solutions.filter(x=>x.time!==s.time);})}>Remove</button></details>)}
    {videos.map((id,i)=><div key={id}><a target="_blank" rel="noreferrer" href={'https://www.youtube.com/watch?v='+id}>YouTube video {i+1}</a>
      <button onClick={()=>change(m=>{m.videos=m.videos.filter(x=>x!==id);})}>Remove</button></div>)}
    {progress.length>0&&<details><summary>Practice history</summary>{progress.map(p=><p key={p.time}>{p.title} · {p.question} · {p.status} {p.mistake!=='none'&&p.mistake}</p>)}
      <button onClick={()=>change(s=>{s.progress=[];delete s.difficulty;})}>Clear practice history</button></details>}
    <small>Stored in this browser only. Clearing site data removes your library.</small>
  </section>;
}
