import {Hint} from '../guide/Offer.jsx';
import {useEffect,useState} from 'react';
import {Calculator,GraduationCap,Orbit,ArrowDown,ArrowUp,Box,Camera,Check,ChevronRight,Columns2,Heart,History,Languages,MessageCircle,Settings,ShoppingBag,Star,User,X,Wrench,Bookmark,SlidersHorizontal} from 'lucide-react';
import {Link,Navigate,useLocation,useNavigate} from 'react-router-dom';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {shortcuts,defaults} from '../../shared/personal.js';
import {loadUserPreferences,saveUserPreferences} from '../utils/preferences.js';
import {loadLocalScans} from '../utils/localScans.js';
import {recent,dismiss,destination,suggested} from './activity.js';

const icons={emi:Calculator,cgpa:GraduationCap,pendulum:Orbit,chat:MessageCircle,camera:Camera,shopping:ShoppingBag,history:History,compare:Columns2,translate:Languages,inside:Box,tools:Wrench,saved:Bookmark,liked:Heart,collections:Star,results:Camera};
function Icon({id}){
  const Glyph=icons[id];
  return <Glyph aria-hidden="true" className="feature-icon" data-tone={shortcuts[id]?.[2]||'blue'}/>;
}
export function Grid({ids,preview=false,onTry}){
  return <div className="quick-grid">{ids.map(id=>{
    const content=<><Icon id={id}/>{shortcuts[id][0]}</>;
    return onTry?<button data-tour={id} key={id} onClick={()=>onTry(id)}>{content}</button>:preview?<span key={id}>{content}</span>:<Link to={shortcuts[id][1]} key={id}>{content}</Link>;
  })}</div>;
}
export function Editor({ids,close,save,demo}){
  const [list,set]=useState(ids);
  function move(from,to){
    if(from<0||from>=list.length||to<0||to>=list.length)return;
    const next=[...list];next.splice(to,0,...next.splice(from,1));set(next);
  }
  return <dialog ref={el=>{if(el&&!el.open)el.showModal()}} className="personal-editor" onCancel={close}>
    <div className="personal-row"><h2>Edit shortcuts</h2><button onClick={close}>Cancel</button></div>
    <Grid ids={list.slice(0,4)} preview/>
    {demo?<p>Sample only · drag or use the arrows.</p>:<Hint id="edit">Drag to reorder or use the arrows.</Hint>}
    {list.map((id,i)=><div className="personal-row" draggable key={id}
      onDragStart={e=>e.dataTransfer.setData('text/plain',String(i))}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('text/plain');if(/^\d+$/.test(from))move(+from,i)}}>
      <Check size={16}/><b>{shortcuts[id][0]}</b>
      <button aria-label={'Move '+shortcuts[id][0]+' up'} disabled={!i} onClick={()=>move(i,i-1)}><ArrowUp/></button>
      <button aria-label={'Move '+shortcuts[id][0]+' down'} disabled={i===list.length-1} onClick={()=>move(i,i+1)}><ArrowDown/></button>
      <button aria-label={'Remove '+shortcuts[id][0]} disabled={list.length===1} onClick={()=>set(list.filter(k=>k!==id))}><X/></button>
    </div>)}
    <h3>Available</h3>
    {Object.keys(shortcuts).filter(id=>!list.includes(id)).map(id=><button key={id} onClick={()=>set([...list,id])}>+ {shortcuts[id][0]}</button>)}
    <div className="personal-row editor-footer"><button onClick={()=>set(defaults)}>Reset</button><button className="personal-primary" onClick={()=>save(list)}>{demo?'Preview order':'Save changes'}</button></div>
  </dialog>;
}

// Keep startup chronological but surface unfinished tasks among nearby activities.
function priority({at,data}){
  if(data.draft||data.question||data.selected?.length||data.values)return at+300000;
  return data.saved?at+60000:at;
}
export function Continuation({rows,remove,onTry}){
  const [more,expand]=useState(false);
  const [scans]=useState(()=>onTry?[]:loadLocalScans());
  if(!rows.length)return null;
  return <section><h2>Continue where you left off</h2>
    {[...rows].sort((a,b)=>priority(b)-priority(a)).slice(0,more?20:3).map(row=>{
      const d=row.data;
      const img=d.scan&&scans.find(s=>s.id===d.scan)?.imageUrl;
      const status=d.draft||d.question||d.query?'Draft':d.selected?.length?d.selected.length+'/2 selected':d.filters?.max?'Max '+d.filters.max.toLocaleString():d.saved?'Saved':'';
      return <div className="personal-row resume-card" key={row.id}>
        <Link onClick={onTry?e=>{e.preventDefault();onTry(row)}:undefined} to={onTry?'#':destination(row)} aria-label={'Continue '+row.title}>
          {img?.startsWith('data:image/')?<img alt="" loading="lazy" src={img}/>:<Icon id={d.kind}/>}
          <span><strong>{row.title}</strong><small>{shortcuts[d.kind]?.[0]||'Scan result'} · {new Date(row.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} {status}</small></span>
          <ChevronRight size={16}/>
        </Link>
        {remove&&<button aria-label={'Dismiss '+row.title} onClick={()=>remove(row.id)}><X size={17}/></button>}
      </div>;
    })}
    {rows.length>3&&<button onClick={()=>expand(!more)}>{more?'Show less':'View more'}</button>}
  </section>;
}

const pages={'AI Search':'/chat',Camera:'/scan?idle=1','Smart Buying':'/shopping',Library:'/history'};
export default function Home(){
  const location=useLocation();
  const navigate=useNavigate();
  const [prefs,setPrefs]=useState(loadUserPreferences);
  const [rows,setRows]=useState(recent);
  const [show,expand]=useState(false);
  const [edit,setEdit]=useState(false);
  const ids=prefs.shortcuts;
  const suggestion=prefs.suggestShortcuts&&!prefs.privateSession?suggested(ids):null;
  const remove=id=>{dismiss(id);setRows(recent())};
  useEffect(()=>{
    function refresh(){setPrefs(loadUserPreferences());setRows(recent())}
    window.addEventListener('luminous-synced',refresh);
    window.addEventListener('pageshow',refresh);
    return ()=>{window.removeEventListener('luminous-synced',refresh);window.removeEventListener('pageshow',refresh)};
  },[]);
  if(location.pathname==='/'&&location.search)return <Navigate replace to={'/scan'+location.search}/>;
  const launch=location.pathname==='/'&&location.key==='default';
  if(launch&&!prefs.privateSession&&prefs.startup!=='Show home'){
    const last=prefs.startup==='Resume last'||prefs.landing==='Last used';
    const target=last&&rows.length&&prefs.startup!=='Fresh session'?destination(rows[0]):pages[prefs.landing];
    if(target)return <Navigate replace to={target}/>;
  }
  return <div className="osee-app-stage"><main className="osee-app-frame prism personal-home">
    <header className="personal-row"><LuminousMark size={34}/><b>Luminous</b>
      <Link aria-label="Profile" to="/profile"><User/></Link><Link aria-label="Settings" to="/settings"><Settings/></Link>
    </header>
    <div className="personal-body">
      <Link to="/chat" className="personal-search"><MessageCircle/>Ask Luminous<ChevronRight/></Link>
      <section>
        <div className="personal-row"><h2>Quick actions</h2><button aria-label="Edit shortcuts" onClick={()=>setEdit(true)}><SlidersHorizontal size={16}/> Edit</button></div>
        <Grid ids={show?ids:ids.slice(0,4)}/>
        {ids.length>4&&<button onClick={()=>expand(!show)}>{show?'Show less':'All shortcuts'}</button>}
        {suggestion&&shortcuts[suggestion]&&<button onClick={()=>setPrefs(saveUserPreferences({shortcuts:[...ids,suggestion]}))}>+ Add {shortcuts[suggestion][0]}</button>}
      </section>
      {(!launch||prefs.startup!=='Fresh session')&&<Continuation rows={rows} remove={remove}/>}
      <button onClick={()=>navigate('/settings/custom')}>Personalize Luminous <ChevronRight size={15}/></button>
      {edit&&<Editor ids={ids} close={()=>setEdit(false)} save={shortcuts=>{setPrefs(saveUserPreferences({shortcuts}));setEdit(false)}}/>}
    </div>
  </main></div>;
}
