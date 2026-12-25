import {Hint} from '../guide/Offer.jsx';
import {useEffect,useState} from 'react';
import './home.css';
import {Sparkles,Search,Folder,Calculator,GraduationCap,Orbit,ArrowDown,ArrowUp,Box,Camera,Check,ChevronRight,Columns2,Heart,History,Languages,MessageCircle,Settings,ShoppingBag,Star,User,X,Wrench,Bookmark,SlidersHorizontal} from 'lucide-react';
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
export function Grid({ids,preview=false,onTry,home=false}){
  return <div className="quick-grid">{ids.map(id=>{
    if(home)return <Feature key={id} id={id}/>;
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

const labels={chat:'AI Search',shopping:'Smart Buying',history:'Library'};
const mainIcons={chat:Sparkles,history:Folder};
const features={...shortcuts,settings:['Settings','/settings','blue'],profile:['Profile','/profile','purple'],
  custom:['Personalization','/settings/custom','violet'],guide:['Guided tour','/guide','green']};
function Feature({id}){
  const [name,path,tone]=features[id];
  const Glyph=mainIcons[id]||icons[id]||{settings:Settings,profile:User,custom:SlidersHorizontal,guide:Orbit}[id];
  return <Link to={path} data-color={tone}><Glyph strokeWidth={2.15}/>{labels[id]||name}</Link>;
}
function FeatureSearch(){
  const [query,setQuery]=useState('');
  const navigate=useNavigate();
  const term=query.trim().toLowerCase();
  const matches=term?Object.keys(features).filter(id=>[id,features[id][0],labels[id],id==='camera'?'scan':'',id==='chat'?'ask luminous luminux':''].join(' ').toLowerCase().includes(term)):[];
  return <form role="search" className="home-find" onSubmit={e=>{e.preventDefault();if(matches.length)navigate(features[matches[0]][1])}}>
    <label><Search/><input type="search" aria-label="Search features" placeholder="Search features (e.g. Camera, Compare, Buy...)" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/></label>
    {term&&<div className="home-matches">{matches.length?matches.map(id=><Feature key={id} id={id}/>):<p role="status">No matching features. Try Camera or Library.</p>}</div>}
  </form>;
}
function Hero(){
  return <div className="home-hero">
    <svg className="home-arc" viewBox="0 0 400 180" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="arc"><stop stopColor="#ce32fb"/><stop offset=".43" stopColor="#226bff"/><stop offset=".72" stopColor="#047abd"/><stop offset="1" stopColor="#00f7ee"/></linearGradient>
        <path id="horizon" d="M-20 91Q175 255 420 54"/>
        <filter id="haze" x="-30%" y="-150%" width="160%" height="400%"><feGaussianBlur stdDeviation="14"/></filter>
        <filter id="edge" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>
      </defs>
      <g fill="none" stroke="url(#arc)">
        <use href="#horizon" strokeWidth="34" opacity=".6" filter="url(#haze)"/>
        <use href="#horizon" strokeWidth="6" opacity=".64" filter="url(#edge)"/>
        <use href="#horizon" strokeWidth="1.3"/>
      </g>
    </svg>
    <div className="home-star"><LuminousMark size={82} lightweight/></div>
    <h1>Welcome to Luminous</h1>
    <p>Explore, create and get things done with AI.</p>
  </div>;
}
function Companion(){
  return <Link to="/chat" className="home-strip home-friend">
    <svg viewBox="0 0 64 58" fill="none" aria-hidden="true">
      <defs><linearGradient id="bot" x1="0" y1="1" x2=".7" y2="0"><stop stopColor="#9965ff"/><stop offset=".45" stopColor="#f4cfff"/><stop offset="1" stopColor="#66beff"/></linearGradient></defs>
      <g stroke="url(#bot)" strokeWidth="4" strokeLinecap="round">
        <path d="M28 16V9M48 11V5M54 14L59 8M57 19L62 18M5 34V42M54 34V42"/>
        <rect x="9" y="18" width="41" height="34" rx="16" fill="#101628" strokeWidth="6"/>
        <path d="M19 37q3-6 6 0M34 37q3-6 6 0" stroke="#8bbdff" strokeWidth="2.6"/>
      </g>
    </svg>
    <span><strong>Your <em>Luminux</em></strong><small>Your personalized AI companion.</small></span><ChevronRight/>
  </Link>;
}
export default function Home(){
  const location=useLocation();
  const [prefs,setPrefs]=useState(loadUserPreferences);
  const [rows,setRows]=useState(recent);
  const [show,expand]=useState(false);
  const [opened,setOpened]=useState(false);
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
  const available=(!launch||prefs.startup!=='Fresh session')&&rows.length>0;
  return <div className="osee-app-stage"><main className="osee-app-frame personal-home nova">
    <div className="nova-scroll">
    <header className="personal-row"><LuminousMark size={36} lightweight/><b>Luminous</b>
      <Link aria-label="Profile" to="/profile"><User/></Link><Link aria-label="Settings" to="/settings"><Settings/></Link>
    </header>
    <Hero/>
    <FeatureSearch/>
      <section>
        <div className="personal-row"><h2>Quick Actions</h2><button aria-label="Edit shortcuts" onClick={()=>setEdit(true)}><SlidersHorizontal size={16}/> Edit</button></div>
        <Grid home ids={show?ids:ids.slice(0,4)}/>
        {ids.length>4&&<button onClick={()=>expand(!show)}>{show?'Show less':'All shortcuts'}</button>}
        {suggestion&&shortcuts[suggestion]&&<button onClick={()=>setPrefs(saveUserPreferences({shortcuts:[...ids,suggestion]}))}>+ Add {shortcuts[suggestion][0]}</button>}
      </section>
      <button className="home-strip" aria-expanded={opened} aria-controls="home-recent" onClick={()=>setOpened(!opened)}>
        <History/><span><strong>Continue where you left off</strong><small>Resume your recent activity</small></span><ChevronRight/>
      </button>
      <div id="home-recent" hidden={!opened}>
        {opened&&(available?<Continuation rows={rows} remove={remove}/>:<p>{prefs.privateSession||!prefs.restoreActivity?'Activity restoration is paused.':'No recent activities yet.'} <Link to="/settings/custom">Personalize Luminous</Link></p>)}
      </div>
      <Companion/>
      {edit&&<Editor ids={ids} close={()=>setEdit(false)} save={shortcuts=>{setPrefs(saveUserPreferences({shortcuts}));setEdit(false)}}/>}
    </div>
  </main></div>;
}
