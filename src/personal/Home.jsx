import {readList,saveOrder} from './catalog.js';
import {currentOwner} from '../utils/identity.js';
import {profilePhoto} from '../utils/profilePhoto.js';
import {Camera,Folder,Scan,Star,Info,Search} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {useNotifications} from '../hooks/useNotifications.js';
export {Editor} from './ShortcutEditor.jsx';
import {useEffect,useState} from 'react';
import './home.css';
import '../styles/discover.css';
import {CircleArrowUp,Bell,ArrowRight,ChevronRight,History,X,SlidersHorizontal} from 'lucide-react';
import {BottomNavigation} from '../components/BottomNavigation.jsx';
import {Motion} from '../components/Motion.jsx';
import {Feedback} from '../components/Controls.jsx';
import {byId,findFeatures} from './features.js';
import {Link,Navigate,useLocation} from 'react-router-dom';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {shortcuts} from '../../shared/personal.js';
import {loadUserPreferences} from '../utils/preferences.js';
import {loadLocalScans} from '../utils/localScans.js';
import {recent,dismiss,destination} from './activity.js';


const featureId=kind=>kind==='pair'?'compare':kind;
function Icon({id}){
  const Glyph=byId[featureId(id)]?.Icon||History;
  return <Glyph aria-hidden="true" className="feature-icon" data-tone={shortcuts[featureId(id)]?.[2]||'blue'}/>;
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
          <span><strong>{row.title}</strong><small>{shortcuts[featureId(d.kind)]?.[0]||'Scan result'} · {new Date(row.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} {status}</small></span>
          <ChevronRight size={16}/>
        </Link>
        {remove&&<button aria-label={'Dismiss '+row.title} onClick={()=>remove(row.id)}><X size={17}/></button>}
      </div>;
    })}
    {rows.length>3&&<button onClick={()=>expand(!more)}>{more?'Show less':'View more'}</button>}
  </section>;
}

const pages={'AI Search':'/chat',Camera:'/scan?idle=1','Smart Buying':'/shopping',Library:'/history',Tools:'/tools'};

function Feature({id,detail=false}){
 const {name,path,tone,Icon,description}=byId[id];
 return <Link to={path} data-color={tone} data-feature={id}><Icon strokeWidth={2.15}/>{detail?<><span>{name}<small>{description}</small></span><ChevronRight/></>:name}</Link>;
}
const toolGroups=[
 ['Visual','Visual intelligence',['camera','inside','visual','capture']],
 ['Everyday','Everyday assistance',['shopping','compare','translate','ocr']],
 ['AI & learning','AI & learning',['chat','study','emi','cgpa','pendulum']],
 ['Organize','Organize',['watch','history','saved','tools','liked','collections']]
];
const toolLabels={
 camera:['Smart Scanner','Identify objects around you','/scan?mode=auto'],
 inside:['SeeThrough','Explore likely inner structures'],
 visual:['Visual explanations','Ask for diagrams and graphs'],
 capture:['3D Scanner','Capture a 360° model','/scan?mode=inside&advanced=1'],
 translate:['Language Bridge','Translate and understand text'],
 ocr:['Text Extractor','Extract text from images'],
 shopping:['Smart Buying','Find prices and buying advice']
};
function Tools({rows}){
 const [filter,choose]=useState('All');
 const [query,search]=useState('');
 const term=query.trim().toLowerCase();
 const matches=new Set(term?findFeatures(term).map(f=>f.id):[]);
 const sections=toolGroups.filter(([label])=>filter==='All'||filter===label).map(([,title,ids])=>[title,ids.filter(id=>byId[id]?.available&&(!term||matches.has(id)||toolLabels[id]?.slice(0,2).join(' ').toLowerCase().includes(term))) ]).filter(([,ids])=>ids.length);
 const [stars,setStars]=useState(()=>readList('luminous.toolStars').filter(id=>byId[id]?.available&&byId[id]?.category!=='Personal'));
 const {notify}=useNotifications();
 function favorite(id){
   try{setStars(saveOrder('luminous.toolStars',id,currentOwner()))}
   catch{notify({title:'Unable to save favourite',type:'error'})}
 }
 const used=[...new Set(rows.map(r=>r.data.kind==='results'?'camera':featureId(r.data.kind)))].filter(id=>byId[id]?.available&&byId[id].category!=='Personal').slice(0,4);
 return <Motion effect="page" className="tools-page discover-page">
   <div className="discover-title"><div><h1>Tools</h1><p>One place for every way to discover.</p></div><Link aria-label="Tool help" to="/settings/help"><Info/></Link></div>
   <label className="discover-search"><Search size={19}/><input type="search" placeholder="Find a tool…" aria-label="Find a tool" value={query} onChange={e=>search(e.target.value)}/></label>
   <div className="discover-tabs">{['All',...toolGroups.map(g=>g[0]),'Favourites','Recent'].map(label=><button key={label} aria-pressed={filter===label} onClick={()=>choose(label)}>{label}</button>)}</div>
   {(filter==='Favourites'||filter==='Recent'?
     [[filter,(filter==='Favourites'?stars:used).filter(id=>!term||matches.has(id)||toolLabels[id]?.[0].toLowerCase().includes(term))]]:sections
   ).map(([title,ids])=><section key={title}>
     <h2>{title}</h2>
     {!ids.length&&<p>{term?'No matching tools.':filter==='Recent'?'Recently used tools will appear here.':'Tap a star to add a favourite.'}</p>}
     <div className="tool-cards">{ids.map(id=>{
       const {name,description,path,Icon,tone}=byId[id];
       const [label,hint,to=path]=toolLabels[id]||[name,description];
       return <article key={id}>
         <Link to={to}><Icon className="feature-icon" data-tone={tone}/><strong>{label}</strong><small>{hint}</small></Link>
         <button aria-label={'Favourite '+label} aria-pressed={stars.includes(id)} onClick={()=>favorite(id)}><Star size={15} fill={stars.includes(id)?'currentColor':'none'}/></button>
       </article>
     })}</div>
   </section>)}
   {!sections.length&&!['Favourites','Recent'].includes(filter)&&<Feedback>No tools found. Try another category or search.</Feedback>}
 </Motion>;
}
function ExplorerHeader(){
  const {user}=useAuth();
  const avatar=profilePhoto()||user?.user_metadata?.avatar_url;
  const {notifications}=useNotifications();
  const [open,toggle]=useState(false);
  return <header className="explorer-bar"
    onKeyDown={e=>{
      if(open&&e.key==='Escape'){
        toggle(false);
        e.currentTarget.querySelector('[aria-expanded]').focus();
      }
    }}
    onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))toggle(false)}}>
      <LuminousMark size={31} lightweight/><b>Luminous</b>
      <button aria-label="Notifications" aria-expanded={open} onClick={()=>toggle(!open)}><Bell/></button>
      <Link className="explorer-avatar" aria-label="Profile" to="/profile">{avatar&&<img src={avatar} alt="" referrerPolicy="no-referrer"/>}</Link>
      {open&&<div className="explorer-alerts">
        <button aria-label="Close notifications" onClick={()=>toggle(false)}><X/></button>
        <strong>Notifications</strong>
        {notifications.map(n=><p key={n.id}>{n.title} {n.message}</p>)}
        <Link to="/settings/updates"><CircleArrowUp size={20}/> Software Update</Link>
      </div>}
    </header>;
}
function preloadScanner(){
  import('../pages/ScannerPage.jsx').catch(()=>{ /* Navigation can retry. */ });
}

function Intro(){
  return <div className="explorer-intro"><small>Your AI Explorer</small>
      <h1>Discover the world<br/>with <span>clarity.</span></h1>
    </div>;
}
function RecentLink({row}){
  const [image]=useState(()=>row?.data.scan&&loadLocalScans().find(scan=>scan.id===row.data.scan)?.imageUrl);
  return <Link className="explorer-recent" to={row?destination(row):'/history'}>
    <span className="recent-art">{!row||row.data.kind==='history'?<Folder className="feature-icon" data-tone="violet"/>:(image?.startsWith('data:image/')?<img src={image} alt=""/>:<Icon id={row.data.kind}/>)}</span>
    <span><strong>{row?.title||'Library'}</strong>
      <small>{row?new Date(row.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'View your discoveries'}</small></span>
    <ArrowRight/>
  </Link>;
}
export default function Home({tools=false}){


  const location=useLocation();
  const [prefs,setPrefs]=useState(loadUserPreferences);
  const [rows,setRows]=useState(recent);
  const [opened,setOpened]=useState(false);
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
  return <div className="osee-app-stage"><main className={'osee-app-frame personal-home nova'+(tools?'':' scan-home')}>
    <div className="nova-scroll" key={location.pathname} id="explorer-top">
    {tools?<Tools rows={rows}/>:<>
    <div className="scan-welcome">
      <ExplorerHeader/>
      <Intro/>
      <div className="scan-feature">
        <div className="scan-photo" onPointerDown={preloadScanner} onFocus={preloadScanner}>
          <Link to="/scan"><Scan aria-hidden="true"/>Start scanning</Link>
          <Link to="/scan?mode=auto" state={{openCamera:true}}><Camera aria-hidden="true"/>Open camera</Link>
        </div>
        <p><Scan size={15} aria-hidden="true"/>Scan objects, plants, text and more</p>
      </div>
      <section className="explorer-continue">
        <div className="personal-row"><h2>Continue</h2>
          {available?<button aria-expanded={opened} onClick={()=>setOpened(!opened)}>{opened?'Show less':'View all'} <ArrowRight/></button>:<Link to="/history">View all <ArrowRight/></Link>}
        </div>
        {opened&&available?<Continuation rows={rows} remove={remove}/>:<RecentLink key={available?rows[0].id:'library'} row={available?rows[0]:null}/>}
      </section>
    </div>
      <Link className="explorer-custom" to="/settings/custom">
        <strong><SlidersHorizontal/> Make Luminous Yours</strong>
        <span>Set your interests and<br/> startup preferences.</span><ArrowRight/>
      </Link>
      </>}
    </div>
    <BottomNavigation home/>
  </main></div>;
}
