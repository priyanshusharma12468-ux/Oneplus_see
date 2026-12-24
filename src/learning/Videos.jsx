import Player from './Player.jsx';
import {useState,useEffect} from 'react';
import {loadUserPreferences} from '../utils/preferences.js';
import {languages,codeFor} from '../utils/translation.js';
import {load} from './resources.js';
import {readMind,updateMind} from '../services/intelligence.js';
import {currentOwner} from '../utils/identity.js';

export default function Videos({topic,owner,onAsk,explicit}){
  const [mind,setMind]=useState(readMind);
  const [language,setLanguage]=useState(()=>mind.enabled&&mind.videoLanguage||codeFor(loadUserPreferences().defaultTranslateLanguage));
  const [level,setLevel]=useState(mind.enabled&&mind.difficulty||'Moderate');
  const [more,setMore]=useState(false);
  const [playing,play]=useState('');
  const [items,setItems]=useState(null);
  const [status,setStatus]=useState();
  const [hidden,hide]=useState([]);
  const [open,setOpen]=useState(explicit);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const region=typeof Intl.Locale==='function'?new Intl.Locale(navigator.language).region:undefined;
    load('/videos',{topic,language,level,more,region},controller.signal)
      .then(r=>{if(!controller.signal.aborted){setStatus(r.status);setItems(r.videos);}})
      .catch(()=>{if(!controller.signal.aborted){setStatus('unavailable');setItems([]);}});
    return ()=>controller.abort();
  },[topic,language,level,more,open]);
  function change(setter,value){
    setItems(null);play('');setter(value);
    if(owner===currentOwner()&&readMind().enabled)setMind(updateMind(s=>{if(s.enabled){s.videoLanguage=setter===setLanguage?value:language;s.difficulty=setter===setLevel?value:level;}}));
  }
  const names={...languages,hinglish:'Hinglish'};
  return <details className="learn-video" open={open} onToggle={e=>{setOpen(e.currentTarget.open);if(!e.currentTarget.open)play('');}}>
    <summary>Learn on YouTube</summary>
    <small>Search YouTube for “{topic}”. Recommendations use metadata only.</small>
    <div><select aria-label="Video language" value={language} onChange={e=>change(setLanguage,e.target.value)}>
      {Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
    <select aria-label="Video difficulty" value={level} onChange={e=>change(setLevel,e.target.value)}>
      {['Easy','Moderate','Challenging'].map(x=><option key={x}>{x}</option>)}</select></div>
    {items?.length===0&&<small role="status">{status==='unconfigured'?'Video recommendations are not configured. Use the YouTube search link below.':
      status==='unavailable'?'Recommendations are temporarily unavailable. Try searching YouTube directly.':'No matching videos. Try another language or level.'}</small>}
    {!items?<small>Looking for videos…</small>:<div className="learn-rail">{items.filter(v=>!hidden.includes(v.id)).map(v=>{
      const saved=mind.videos?.includes(v.id);
      return <article key={v.id}>
        {playing===v.id?<Player video={v}/>:<button className="learn-thumb" onClick={()=>play(v.id)}><img loading="lazy" alt="" src={'https://i.ytimg.com/vi/'+v.id+'/mqdefault.jpg'}/>▶ Play video</button>}
        <strong>{v.title}</strong><small>{v.channel} · {Math.floor(v.seconds/60)}:{String(v.seconds%60).padStart(2,'0')} · {v.date} · {v.audio||'Audio language unknown'}</small>
        <p>{v.category} · {v.reason}</p>
        <a target="_blank" rel="noreferrer" href={'https://www.youtube.com/watch?v='+v.id}>Watch on YouTube</a>
        <button aria-pressed={!!saved} onClick={()=>{if(owner===currentOwner())setMind(updateMind(s=>{
          const ids=s.videos||[];s.videos=ids.includes(v.id)?ids.filter(id=>id!==v.id):[v.id,...ids].slice(0,40);
        }));}}>{saved?'Saved':'Save for later'}</button>
        <button onClick={()=>hide([...hidden,v.id])}>Not relevant</button>
      </article>;
    })}</div>}
    {items?.length>0&&!more&&<button onClick={()=>change(setMore,true)}>More videos</button>}
    <button onClick={()=>onAsk('Explain this concept in simpler terms: '+topic)}>Explain topic</button>
    <a target="_blank" rel="noreferrer" href={'https://www.youtube.com/results?search_query='+encodeURIComponent(topic+' '+names[language]+' '+level)}>Search YouTube ↗</a>
  </details>;
}
