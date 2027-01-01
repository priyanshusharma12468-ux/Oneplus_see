import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,Search,BookOpen,Cloud,User,Sparkle,ShieldCheck} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {accountLabel} from '../utils/identity.js';
import {profilePhoto} from '../utils/profilePhoto.js';
import '../styles/settingsViews.css';

import {categories} from './settingsCategories.js';
import UpdateNotice from '../updates/UpdateNotice.jsx';

export function AccountHead({title,to}){
  return <header className="account-header"><Link className="account-icon" aria-label="Back" to={to}><ArrowLeft size={19}/></Link><h1>{title}</h1></header>;
}

export function Avatar({name,user,photo=profilePhoto()}){
  const words=name.trim().split(/\s+/);
  const initials=words.length>1?words[0][0]+words.at(-1)[0]:name.slice(0,2);
  const src=photo||user?.user_metadata?.avatar_url;
  return <span className="portrait" aria-hidden="true">{src?<img src={src} referrerPolicy="no-referrer" alt=""/>:initials.toUpperCase()}</span>;
}

export function SettingLink({id,item,tile=false}){
  const [path,title,Icon,tone,hint]=item||categories.find(row=>row[0]===id);
  return <Link data-tone={tone} className={tile?'pref-tile account-glass':'account-row'} to={path.startsWith('/')?path:'/settings/'+path}>
    <span className="account-badge"><Icon/></span>
    <span className="account-copy"><strong>{title}</strong><small>{hint}</small></span>
  </Link>;
}

function Filter({label,value,set}){
  return <label className="pref-filter"><Search size={18}/><input aria-label={label} type="search" placeholder={label} value={value} onChange={e=>set(e.target.value)}/></label>;
}

// Discovery only. The separate dashboard validates each request with Supabase.
function OwnerShortcut({user}){
  const [verified,setVerified]=useState(null);
  useEffect(()=>{
    if(!user?.email_confirmed_at || user.isLocal || !globalThis.crypto?.subtle)return;
    let active=true;
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(user.id)).then(bytes=>{
      const fingerprint=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
      if(active && fingerprint==='2cef08e45c24ba78740650f4753e448e7a3680ef68507345b6496493dc19d10a')setVerified(user);
    }).catch(()=>{});
    return ()=>{active=false;};
  },[user]);
  if(!user || verified!==user)return null;
  return <a className="account-row account-glass" data-tone="blue" href="https://luminous-control-centre.vercel.app/" target="_blank" rel="noopener noreferrer">
    <span className="account-badge"><ShieldCheck/></span>
    <span className="account-copy"><strong>Control Centre</strong><small>Open your private admin dashboard</small></span>
  </a>;
}

export function SettingsHome({prefs}){
  const {user}=useAuth();
  const name=prefs.displayName||user?.user_metadata?.full_name||accountLabel(user);
  const [query,set]=useState('');
  const term=query.trim().toLowerCase();
  const matches=[['/profile','Account',User,'blue','Profile, name & sign-in','email login logout'],...categories].filter(row=>[row[1],row[4],row[5]].join(' ').toLowerCase().includes(term));
  return <>
    <header className="pref-title"><h1>Settings</h1><p>A little more you.</p></header>
    <Link to="/profile" className="account-row account-glass pref-owner"><Avatar name={name} user={user}/><span className="account-copy"><strong>{name}</strong><small>{!user?'Sign in or create an account':user.isLocal?'Local account':user.email&&!user.email.endsWith('.invalid')?user.email:'Personal account'}</small></span></Link>
    <UpdateNotice/>
    <OwnerShortcut user={user}/>
    <Filter label="Find a setting" value={query} set={set}/>
    {term?<section><h2>Search results</h2>{matches.length?<div className="account-glass">{matches.map(item=><SettingLink key={item[0]} item={item}/>)}</div>:<p role="status">No matching settings. Try “camera” or “theme”.</p>}</section>:<>
      <Link to="/settings/custom"><PanelArt name="space" height={234} alt="Your space. Every detail, tailored to you."/></Link>
      <section><h2>Your experience</h2><div className="pref-grid">{categories.slice(0,4).map(item=><SettingLink key={item[0]} item={item} tile/>)}</div></section>
      <section><h2>Manage Luminous</h2><div className="account-glass">{[categories[9],...categories.slice(4,8),categories[8]].map(item=><SettingLink key={item[0]} item={item}/>)}</div></section>
      {user?.email_confirmed_at&&!user.isLocal&&!prefs.privateSession&&<section className="account-glass account-row"><div className="account-copy">
        <strong>Live country count</strong>
        <small>Share your approximate network country with Luminous while this tab is active. No GPS or name. Sharing stops when you leave the tab. Counts expire within 90 seconds.</small>
        <button type="button" onClick={()=>window.dispatchEvent(new Event('luminous:share-country'))}>Share country for this session</button>
      </div></section>}
      <footer className="pref-foot">Luminous 2.5 · See more. Understand deeper.</footer>
    </>}
  </>;
}

function PanelArt({name,height,alt}){
  return <img className="pref-art" fetchPriority="high" decoding="async" src={`/settings/${name}.webp`} width="700" height={height} alt={alt}/>;
}

const banners={
  intelligence:[414,'Intelligence, your way. Make Luminous work the way you think.'],
  language:[234,'Beyond words. Discover in the language you prefer.'],
  sync:[414,'Together, everywhere. Your discoveries across connected devices.'],
  help:[416,'Here when you need us. Find answers and get back to discovering.'],
};

export function Intro({section,profile}){
  if(banners[section]){
    const [height,alt]=banners[section];
    return <PanelArt name={section} height={height} alt={alt}/>;
  }
  if(section==='data')return <div className="pref-privacy">
    <PanelArt name="data" height={294} alt=""/>
    <strong>Control starts with you.</strong>
    <p>Understand and manage what Luminous can access.</p>
  </div>;
  const content={
    appearance:['Make it yours.','A calm, comfortable experience.'],
    performance:['Smooth by design.','Balance speed, power and visual quality.'],
    camera:['Capture with clarity.','Fine-tune your scanning experience.'],
    storage:['Make space.','Manage local files and offline downloads.'],
  }[section];
  if(!content)return null;
  return <>
    <div className="pref-title"><strong>{content[0]}</strong><p>{content[1]}</p></div>
    {section==='camera'&&<PanelArt name="camera" height={350} alt="Example camera preview with framing grid"/>}
    {section==='performance'&&(profile.name==='Balanced'
      ? <PanelArt name="balanced" height={356} alt="Balanced profile selected. Illustration only."/>
      : <div className="pref-gauge">
      <svg viewBox="0 0 200 110" aria-hidden="true"><path d="M12 100a88 88 0 0 1 176 0" pathLength="100"/><path d="M12 100a88 88 0 0 1 176 0" pathLength="100" strokeDasharray={(profile.fps?Math.round(profile.fps/120*100):55)+' 100'}/></svg>
      <strong>{profile.name}</strong><small>{profile.fps?profile.fps+' fps target':'Adaptive target'}</small>
    </div>)}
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
    <SettingLink tile item={['/tools','Tool guides',Sparkle,'violet','Explore your tools']}/>
    </div></section>
    <section className="pref-assist"><strong><Sparkle size={18}/> Ask Luminous</strong>
      <p>Get guidance about using your tools.</p>
      <Link className="identity-primary" to="/chat">Start a conversation</Link>
    </section>
    <section><h2>Frequently asked</h2><div className="account-glass">
      {[['Where are my saved scans?','Open Library and choose Saved to see your bookmarks.'],['How do I sign in?','Enter your email and use the latest six-digit code within five minutes.'],['Does clearing the cache remove scans?','Clearing cached previews removes local images. Clearing scan history is a separate action.']].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </div></section></>;
}
