import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Bookmark} from 'lucide-react';
import {currentOwner} from '../utils/identity.js';
import {MarkdownText} from '../components/MarkdownText.jsx';
import {apiFetch} from '../services/apiClient.js';
import './learning.css';
export default function Library({state,change,owner,cloud}){
  const [status,setStatus]=useState('');
  const [saving,setSaving]=useState(false);
  const {solutions=[],videos=[],progress=[],format,videoLanguage,difficulty}=state;
  async function backup(action){
    if(owner!==currentOwner()||saving)return;
    if(action==='save'&&!confirm('Replace your private Supabase backup with your saved answers, video IDs and learning preferences?'))return;
    if(action==='load'&&!confirm('Replace local bookmarks and learning preferences with your backup?'))return;
    if(action==='delete'&&!confirm('Delete your Supabase learning backup?'))return;
    setSaving(true);
    try{
      const data=await apiFetch('/api/learn/library',{method:'POST',body:JSON.stringify({action,
        library:action==='save'?{solutions,videos,format,videoLanguage,difficulty}:undefined})});
      if(owner!==currentOwner())return;
      if(action==='load'&&data.library)change(s=>Object.assign(s,{format:undefined,difficulty:undefined,videoLanguage:undefined},data.library));
      setStatus(action==='load'&&!data.library?'No backup found.':'Done.');
    }catch(e){setStatus(e.message);}
    finally{setSaving(false);}
  }
  return <section className="account-glass learning">
    <h2><Bookmark className="feature-icon" data-tone="blue"/> Study library</h2>
    <small>{solutions.length} answers · {videos.length} videos · {progress.filter(p=>p.status==='correct').length} correct in {progress.length} recent attempts</small>
    {state.enabled&&<small>{format||'Adaptive format'} · {difficulty||'Adaptive level'} · {videoLanguage||'Default video language'}</small>}
    {solutions.map(s=><details key={s.time}><summary>{s.question}</summary><MarkdownText content={s.answer}/>
      <Link to={'/chat?q='+encodeURIComponent(('Continue studying '+s.question+' — '+s.answer).slice(0,1500))}>Continue in chat</Link>
      <button onClick={()=>change(m=>{m.solutions=m.solutions.filter(x=>x.time!==s.time);})}>Remove</button></details>)}
    {videos.map((id,i)=><div key={id}><a target="_blank" rel="noreferrer" href={'https://www.youtube.com/watch?v='+id}>YouTube video {i+1}</a>
      <button onClick={()=>change(m=>{m.videos=m.videos.filter(x=>x!==id);})}>Remove</button></div>)}
    {progress.length>0&&<details><summary>Practice history</summary>{progress.map(p=><p key={p.time}>{p.title} · {p.question} · {p.status} {p.mistake!=='none'&&p.mistake}</p>)}
      <button onClick={()=>change(s=>{s.progress=[];delete s.difficulty;})}>Clear practice history</button></details>}
    {cloud&&<details><summary>Private learning backup</summary><small>Manual only. Resetting this device leaves your cloud copy intact.</small>
      {['save','load','delete'].map(action=><button key={action} disabled={saving} onClick={()=>backup(action)}>{action} backup</button>)}{status}</details>}
  </section>;
}
