import {Selection} from '../components/Selection.jsx';
import {unique} from '../../shared/recommendations.js';
import {Bookmark,ChevronDown,ExternalLink,Play,Video,Ellipsis} from 'lucide-react';
import Player from './Player.jsx';
import {useState,useEffect} from 'react';
import {loadUserPreferences} from '../utils/preferences.js';
import {languages,codeFor} from '../utils/translation.js';
import {load} from './resources.js';
import {readMind,updateMind} from '../services/intelligence.js';
import {currentOwner} from '../utils/identity.js';

function Thumbnail({video,onPlay}){
  const [failures,setFailures]=useState(0);
  return <button type="button" className="learn-thumb" onClick={onPlay} aria-label={'Play '+video.title}>
    {failures>=2?<Video size={32}/>:<img width="320" height="180" fetchPriority="low" decoding="async" alt="" referrerPolicy="no-referrer"
      src={'https://i.ytimg.com/vi/'+video.id+(failures?'/hqdefault.jpg':'/mqdefault.jpg')} onError={()=>setFailures(n=>n+1)}/>}
    <span><Play size={17} fill="white"/></span>
    <time>{Math.floor(video.seconds/60)}:{String(video.seconds%60).padStart(2,'0')}</time>
  </button>;
}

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
    if(!open||items!==null)return;
    const controller=new AbortController();
    const region=typeof Intl.Locale==='function'?new Intl.Locale(navigator.language).region:undefined;
    load('/videos',{topic,language,level,more,region},controller.signal)
      .then(r=>{if(!controller.signal.aborted){setStatus(r.status);setItems(r.videos);}})
      .catch(()=>{if(!controller.signal.aborted){setStatus('unavailable');setItems([]);}});
    return ()=>controller.abort();
  },[topic,language,level,more,open,items]);
  function change(setter,value){
    setItems(null);play('');setter(value);hide([]);if(setter!==setMore)setMore(false);
    if(owner===currentOwner()&&readMind().enabled)setMind(updateMind(s=>{if(s.enabled){s.videoLanguage=setter===setLanguage?value:language;s.difficulty=setter===setLevel?value:level;}}));
  }
  const names={...languages,hinglish:'Hinglish'};
  return <details className="learn-video" open={open} onToggle={e=>{setOpen(e.currentTarget.open);if(!e.currentTarget.open)play('');}}>
    <summary><span><Play size={14} fill="white"/></span>Learn on YouTube<ChevronDown size={17}/></summary>
    <div className="video-filters"><Selection label="Video language" value={language} onChange={nextValue=>change(setLanguage,nextValue)} variant={'search'}
      options={Object.entries(names).map(([value,label])=>({value,label}))}/>
    <Selection label="Video difficulty" value={level} onChange={nextValue=>change(setLevel,nextValue)}
      options={['Easy','Moderate','Challenging']}/></div>
    {items?.length===0&&<small role="status">{status==='unconfigured'?'Video recommendations are not configured. Use the YouTube search link below.':
      status==='unavailable'?'Recommendations are temporarily unavailable. Try searching YouTube directly.':'No matching videos. Try another language or level.'}</small>}
    {!items?<div className="video-pending" role="status"><Video size={20}/>Finding videos…</div>:<div className="learn-rail">{unique(items).filter(v=>!hidden.includes(v.id)).map(v=>{
      const saved=mind.videos?.includes(v.id);
      return <article key={v.id}>
        {playing===v.id?<Player video={v}/>:<Thumbnail video={v} onPlay={()=>play(v.id)}/>}
        <div className="video-info"><strong dir="auto">{v.title}</strong><small>{v.channel} · {v.date.slice(0,4)}{v.audio?' · '+v.audio.toUpperCase():''}</small>
        <div className="video-actions">
        <a target="_blank" rel="noreferrer" href={'https://www.youtube.com/watch?v='+v.id}><ExternalLink size={14}/>YouTube</a>
        <button aria-label={saved?'Remove saved video':'Save for later'} aria-pressed={!!saved} onClick={()=>{if(owner===currentOwner())setMind(updateMind(s=>{
          const ids=s.videos||[];s.videos=ids.includes(v.id)?ids.filter(id=>id!==v.id):[v.id,...ids].slice(0,40);
        }));}}><Bookmark size={16} fill={saved?'currentColor':'none'}/></button>
        <details><summary aria-label="Video options"><Ellipsis size={19}/></summary>
          <small>{v.category} · {v.reason}</small>
          <button onClick={()=>{play('');hide([...hidden,v.id]);}}>Not relevant</button>
        </details></div></div>
      </article>;
    })}</div>}
    {items?.length>0&&items.every(v=>hidden.includes(v.id))&&<button onClick={()=>hide([])}>Restore hidden videos</button>}
    <div className="video-links">
    {items?.length>0&&!more&&<button onClick={()=>change(setMore,true)}>More videos</button>}
    <button onClick={()=>onAsk('Explain this concept in simpler terms: '+topic)}>Explain topic</button>
    <a target="_blank" rel="noreferrer" href={'https://www.youtube.com/results?search_query='+encodeURIComponent(topic+' '+names[language]+' '+level)}>Search YouTube ↗</a></div>
  </details>;
}
