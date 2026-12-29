import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpRight,ArrowLeft,Search,ChevronRight,BookOpen,LayoutGrid,MessageCircle,Cloud,Globe,ShieldCheck,Sparkles,User,Scan} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {accountLabel} from '../utils/identity.js';
import {languages} from '../utils/translation.js';
import {choices} from '../../shared/personal.js';
import {LuminousMark} from './LuminousMark.jsx';
import '../styles/settingsViews.css';

import {categories} from './settingsCategories.js';

export function AccountHead({title,to}){
  return <header className="account-header"><Link className="account-icon" aria-label="Back" to={to}><ArrowLeft size={19}/></Link><h1>{title}</h1></header>;
}

export function Avatar({name,user}){
  const words=name.trim().split(/\s+/);
  const initials=words.length>1?words[0][0]+words.at(-1)[0]:name.slice(0,2);
  const src=user?.user_metadata?.avatar_url;
  return <span className="portrait" aria-hidden="true">{src?<img src={src} referrerPolicy="no-referrer" alt=""/>:initials.toUpperCase()}</span>;
}

export function SettingLink({id,item,tile=false}){
  const [path,title,Icon,tone,hint]=item||categories.find(row=>row[0]===id);
  return <Link data-tone={tone} className={tile?'pref-tile account-glass':'account-row'} to={path.startsWith('/')?path:'/settings/'+path}>
    <span className="account-badge"><Icon/></span>
    <span className="account-copy"><strong>{title}</strong><small>{hint}</small></span>
    {tile?<ArrowUpRight size={18}/>:<ChevronRight/>}
  </Link>;
}

function Filter({label,value,set}){
  return <label className="pref-filter"><Search size={18}/><input aria-label={label} type="search" placeholder={label} value={value} onChange={e=>set(e.target.value)}/></label>;
}

export function SettingsHome({prefs}){
  const {user}=useAuth();
  const name=prefs.displayName||user?.user_metadata?.full_name||accountLabel(user);
  const [query,set]=useState('');
  const term=query.trim().toLowerCase();
  const matches=[['/profile','Account',User,'blue','Profile, name & sign-in','email login logout'],...categories].filter(row=>[row[1],row[4],row[5]].join(' ').toLowerCase().includes(term));
  return <>
    <header className="pref-title"><h1>Settings</h1><p>A little more you.</p></header>
    <Link to="/profile" className="account-row pref-owner"><Avatar name={name} user={user}/><span className="account-copy"><strong>{name}</strong><small>{!user?'Sign in or create an account':user.isLocal?'Local account':'Personal account'}</small></span><ChevronRight/></Link>
    <Filter label="Find a setting" value={query} set={set}/>
    {term?<section><h2>Search results</h2>{matches.length?<div className="account-glass">{matches.map(item=><SettingLink key={item[0]} item={item}/>)}</div>:<p role="status">No matching settings. Try “camera” or “theme”.</p>}</section>:<>
      <Link to="/settings/custom" className="pref-banner"><div><strong>Your space.</strong><p>Every detail, tailored to you.</p></div><span className="pref-orbit"><LuminousMark size={38} lightweight/></span></Link>
      <section><h2>Your experience</h2><div className="pref-grid">{categories.slice(0,4).map(item=><SettingLink key={item[0]} item={item} tile/>)}</div></section>
      <section><h2>Manage Luminous</h2><div className="account-glass">{categories.slice(4,9).map(item=><SettingLink key={item[0]} item={item}/>)}</div></section>
    </>}
  </>;
}

export function Intro({section,profile,mode}){
  const content={
    appearance:['Make it yours.','A calm, comfortable experience.'],
    intelligence:['Intelligence, your way.','Choose how Luminous answers you.',Sparkles],
    performance:['Smooth by design.','Balance speed, power and visual quality.'],
    camera:['Capture with clarity.','Fine-tune your scanning experience.'],
    language:['Beyond words.','Choose your preferred languages.',Globe],
    data:['Control starts with you.','Manage access and your saved data.',ShieldCheck],
    storage:['Make space.','Manage local files and offline downloads.'],
    sync:['Together, everywhere.','Keep your preferences across devices.',Cloud],
    help:['Here when you need us.','Find answers and learn the basics.',MessageCircle],
  }[section];
  if(!content)return null;
  const [title,sub,Icon]=content;
  return <>
    <div className={Icon?'pref-banner '+section:'pref-title'} data-tone={categories.find(r=>r[0]===section)[3]}>
      {Icon&&<span className="pref-orbit"><Icon size={36}/></span>}
      <div><strong>{title}</strong><p>{sub}</p></div>
    </div>
    {section==='camera'&&<div className="pref-landscape"><span>{mode} · Preview</span><Scan size={68} strokeWidth={1.2}/></div>}
    {section==='performance'&&<div className="pref-gauge">
      <svg viewBox="0 0 200 110" aria-hidden="true"><path d="M12 100a88 88 0 0 1 176 0" pathLength="100"/><path d="M12 100a88 88 0 0 1 176 0" pathLength="100" strokeDasharray={(profile.fps?Math.round(profile.fps/120*100):55)+' 100'}/></svg>
      <strong>{profile.name}</strong><small>{profile.fps?profile.fps+' fps target':'Adaptive target'}</small>
    </div>}
  </>;
}

export function LanguageSettings({prefs,change}){
  const [query,set]=useState('');
  const list=Object.entries(languages).filter(([code,name])=>(code+' '+name).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <label className="account-glass account-row"><span className="account-copy">AI response language</span>
      <select value={prefs.answerLanguage} onChange={e=>change('answerLanguage',e.target.value)}>{choices.answerLanguage.map(v=><option key={v}>{v}</option>)}</select></label>
    <section><h2>Translate into</h2><Filter label="Find your language" value={query} set={set}/>
      <div className="pref-options">{list.map(([code,name])=><button key={code} className="account-row account-glass" aria-pressed={name===prefs.defaultTranslateLanguage} onClick={()=>change('defaultTranslateLanguage',name)}><span className="account-badge">{code.toUpperCase()}</span><span className="account-copy">{name}</span><i/></button>)}
      {!list.length&&<p role="status">No languages found.</p>}</div>
    </section>
  </>;
}

export function SyncSettings({prefs,toggle}){
  const {user}=useAuth();
  const [status,set]=useState('');
  useEffect(()=>{
    const show=e=>set(e.detail);
    window.addEventListener('luminous-sync-status',show);
    return ()=>window.removeEventListener('luminous-sync-status',show);
  },[]);
  return user&&!user.isLocal?<><section className="account-glass">
    {toggle('cloudSync','Automatic sync','Preferences, shortcuts, shopping drafts and supported collections.')}
    <p role="status" className="settings-note">{prefs.privateSession?'Sync paused during private sessions.':!prefs.cloudSync?'Sync is off.':status||'Enable sync on each device. Newer revisions take priority.'}</p>
    </section><button className="identity-primary" disabled={!prefs.cloudSync||prefs.privateSession} onClick={()=>window.dispatchEvent(new Event('luminous-retry'))}>Sync now</button>
    <div className="account-glass"><SettingLink id="custom"/><SettingLink item={['/library/cloud','Cloud library',Cloud,'blue','Open your saved content']}/></div></>:<Link className="identity-primary" to="/auth?next=/settings/sync">Sign in with email to sync</Link>;
}

export function HelpSettings(){
  return <><section><h2>Explore & learn</h2><div className="pref-grid">
    <SettingLink tile item={['/guide','Getting started',BookOpen,'blue','Take a guided tour']}/>
    <SettingLink tile item={['/tools','Tool guides',LayoutGrid,'violet','Explore your tools']}/>
    </div></section>
    <Link className="identity-primary" to="/chat">Ask Luminous <ArrowUpRight size={17}/></Link>
    <section><h2>Frequently asked</h2><div className="account-glass">
      {[['Where are my saved scans?','Open Library and choose Saved to see your bookmarks.'],['How do I sign in?','Enter your email and use the latest six-digit code within five minutes.'],['Does clearing the cache remove scans?','Clearing cached previews removes local images. Clearing scan history is a separate action.']].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </div></section></>;
}
