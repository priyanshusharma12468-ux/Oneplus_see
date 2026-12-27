import {useAuth} from '../context/authContextValue.js';
import {useNotifications} from '../hooks/useNotifications.js';
import {Editor} from './ShortcutEditor.jsx';
export {Editor};
import {useEffect,useState} from 'react';
import './home.css';
import {Sparkles,Search,Folder,Bell,ArrowRight,House,LayoutGrid,Calculator,GraduationCap,Orbit,Box,Camera,ChevronRight,Columns2,Heart,History,Languages,MessageCircle,Settings,ShoppingBag,Star,User,X,Wrench,Bookmark,SlidersHorizontal} from 'lucide-react';
import {Link,Navigate,useLocation,useNavigate} from 'react-router-dom';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {shortcuts} from '../../shared/personal.js';
import {loadUserPreferences,saveUserPreferences} from '../utils/preferences.js';
import {loadLocalScans} from '../utils/localScans.js';
import {recent,dismiss,destination,suggested} from './activity.js';

const icons={emi:Calculator,cgpa:GraduationCap,pendulum:Orbit,chat:MessageCircle,camera:Camera,shopping:ShoppingBag,history:History,compare:Columns2,translate:Languages,inside:Box,tools:Wrench,saved:Bookmark,liked:Heart,collections:Star,results:Camera};
function Icon({id}){
  const Glyph=icons[id]||History;
  return <Glyph aria-hidden="true" className="feature-icon" data-tone={shortcuts[id]?.[2]||'blue'}/>;
}
export function Grid({ids,preview=false,onTry,home=false}){
  return <div className="quick-grid">{ids.map(id=>{
    if(home)return <Feature key={id} id={id}/>;
    const content=<><Icon id={id}/>{shortcuts[id][0]}</>;
    return onTry?<button data-tour={id} key={id} onClick={()=>onTry(id)}>{content}</button>:preview?<span key={id}>{content}</span>:<Link to={shortcuts[id][1]} key={id}>{content}</Link>;
  })}</div>;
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

const labels={chat:'Ask AI',inside:'See Through',history:'Library'};
const mainIcons={chat:Sparkles,history:Folder};
const features={...shortcuts,settings:['Settings','/settings','blue'],profile:['Profile','/profile','purple'],
  custom:['Personalization','/settings/custom','violet'],guide:['Guided tour','/guide','green']};
function Feature({id}){
  const [name,path,tone]=features[id];
  const Glyph=mainIcons[id]||icons[id]||{settings:Settings,profile:User,custom:SlidersHorizontal,guide:Orbit}[id];
  return <Link to={path} data-color={tone} data-feature={id}><Glyph strokeWidth={2.15}/>{labels[id]||name}</Link>;
}
function FeatureSearch(){
  const [query,setQuery]=useState('');
  const navigate=useNavigate();
  const term=query.trim().toLowerCase();
  const matches=term?Object.keys(features).filter(id=>[id,features[id][0],labels[id],id==='camera'?'scan':'',id==='chat'?'ask luminous luminux':''].join(' ').toLowerCase().includes(term)):[];
  return <form role="search" className="home-find" onSubmit={e=>{e.preventDefault();if(matches.length)navigate(features[matches[0]][1])}}>
    <label><Search/><input type="search" aria-label="Search features" placeholder="Search features (e.g. Translate, Compare)" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/></label>
    {term&&<div className="home-matches">{matches.length?matches.map(id=><Feature key={id} id={id}/>):<p role="status">No matching features. Try Camera or Library.</p>}</div>}
  </form>;
}
function ExplorerHeader(){
  const {user}=useAuth();
  const avatar=user?.user_metadata?.avatar_url;
  const {notifications}=useNotifications();
  const [open,toggle]=useState(false);
  return <header className="explorer-bar">
      <LuminousMark size={31} lightweight/><b>Luminous</b>
      <button aria-label="Notifications" aria-expanded={open} onClick={()=>toggle(!open)}><Bell/></button>
      <Link className="explorer-avatar" aria-label="Profile" to="/profile">{avatar&&<img src={avatar} alt="" referrerPolicy="no-referrer"/>}</Link>
      {open&&<div className="explorer-alerts" onKeyDown={e=>{if(e.key==='Escape')toggle(false)}}>
        <button aria-label="Close notifications" onClick={()=>toggle(false)}><X/></button>
        <strong>Notifications</strong>
        {notifications.length?notifications.map(n=><p key={n.id}>{n.title} {n.message}</p>):<p>No new notifications</p>}
      </div>}
    </header>;
}
function Intro(){
  return <div className="explorer-intro"><small>Your AI Explorer</small>
      <h1>Understand<br/>the world around <span>you</span></h1>
    </div>;
}
function RecentLink({row}){
  const [image]=useState(()=>row?.data.scan&&loadLocalScans().find(scan=>scan.id===row.data.scan)?.imageUrl);
  return <Link className="explorer-recent" to={row?destination(row):'/history'}>
    <span className="recent-art">{!row?<History/>:(image?.startsWith('data:image/')?<img src={image} alt=""/>:<Icon id={row.data.kind}/>)}</span>
    <span><strong>{row?.title||'Scan history'}</strong>
      <small>{row?new Date(row.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'View past scans'}</small></span>
    <ArrowRight/>
  </Link>;
}
export default function Home(){
  const [tools,setTools]=useState(false);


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
    <div className="nova-scroll" id="explorer-top">
    <ExplorerHeader/>
    <Intro/>
    <FeatureSearch/>
      <section>
        <div className="personal-row"><h2>Quick Actions</h2><button aria-label="Edit shortcuts" onClick={()=>setEdit(true)}><SlidersHorizontal size={16}/> Customize</button></div>
        <Grid home ids={show?ids:ids.slice(0,4)}/>
        {ids.length>4&&<button onClick={()=>expand(!show)}>{show?'Show less':'All shortcuts'}</button>}
        {suggestion&&shortcuts[suggestion]&&<button onClick={()=>setPrefs(saveUserPreferences({shortcuts:[...ids,suggestion]}))}>+ Add {shortcuts[suggestion][0]}</button>}
      </section>
      <section className="explorer-continue">
        <div className="personal-row"><h2>Continue</h2>
          {available?<button aria-expanded={opened} onClick={()=>setOpened(!opened)}>{opened?'Show less':'View all'} <ArrowRight/></button>:<Link to="/history">View all <ArrowRight/></Link>}
        </div>
        {opened&&available?<Continuation rows={rows} remove={remove}/>:<RecentLink key={available?rows[0].id:'sample'} row={available?rows[0]:null}/>}
      </section>
      <Link className="explorer-custom" to="/settings/custom">
        <strong><SlidersHorizontal/> Make Luminous Yours</strong>
        <span>Choose your quick actions, interests<br/> and experience.</span><ArrowRight/>
      </Link>
      {tools&&<dialog className="explorer-tools" aria-label="Tools" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>setTools(false)}>
        <div className="personal-row"><h2>Tools</h2><button aria-label="Close tools" onClick={()=>setTools(false)}><X/></button></div>
        <ExplorerHeader/>
        <Grid home ids={Object.keys(shortcuts)}/>
      </dialog>}
      {edit&&<Editor ids={ids} close={()=>setEdit(false)} save={shortcuts=>{setPrefs(saveUserPreferences({shortcuts}));setEdit(false)}}/>}
    </div>
    <nav className="explorer-nav" aria-label="Main navigation">
      <button aria-current="page" onClick={()=>document.getElementById('explorer-top').scrollTo(0,0)}><House/>Home</button>
      <button onClick={()=>setTools(true)}><LayoutGrid/>Tools</button>
      <Link to="/history"><Bookmark/>Library</Link>
      <Link to="/settings"><Settings/>Settings</Link>
    </nav>
  </main></div>;
}
