import { feedback, readMind, updateMind } from '../services/intelligence.js';
import {useAuth} from '../context/authContextValue.js';
import {accountLabel,currentOwner} from '../utils/identity.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Settings, ShieldCheck, Paintbrush, Sparkles, ChartNoAxesColumnIncreasing, HardDrive, Bookmark, Camera, ChevronRight, Clock, Heart, Pencil, ScanLine, Star } from 'lucide-react';
import { useScans } from '../hooks/useScans.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { Modal } from '../components/Modal.jsx';
import '../styles/account.css';

function initials(name) {
  const words=String(name || 'Guest').trim().split(/\s+/);
  return (words.length>1 ? words[0][0]+words.at(-1)[0] : words[0].slice(0,2)).toUpperCase();
}

function Learn({owner}) {
  const [mind,setMind] = useState(readMind);
  const [detail,setDetail] = useState('');
  const [rating,setRating] = useState(0);
  const [issues,setIssues] = useState([]);
  if (!mind.surveys || !mind.pending) return null;
  function respond(answer) {
    if (owner===currentOwner()) setMind(updateMind(s=>feedback(s,answer,detail,rating,issues)));
  }
  return <section className="account-glass mind-survey">
    <h2>Luminous Learn</h2>
    <p>{mind.pending.question}</p>
    <div role="group" aria-label="Rate the experience">{[1,2,3,4,5].map(n=>
      <button key={n} className="btn" aria-label={n+' stars'} aria-pressed={n===rating} onClick={()=>setRating(n===rating?0:n)}>
        <Star size={17} fill={n<=rating?'currentColor':'none'}/>
      </button>)}</div>
    <details><summary>What could improve?</summary>
      {['Incorrect identification','Too brief','Too detailed','Too slow'].map(issue=>
        <label key={issue}><input type="checkbox" checked={issues.includes(issue)}
          onChange={e=>setIssues(e.target.checked?[...issues,issue]:issues.filter(v=>v!==issue))}/> {issue}</label>)}
    </details>
    <input className="input-field" placeholder="Optional feedback" aria-label="Feedback" maxLength={240} value={detail} onChange={e=>setDetail(e.target.value)}/>
    <div>{['yes','no','skip'].map(answer=><button key={answer} className="btn" onClick={()=>respond(answer)}>{answer}</button>)}</div>
  </section>;
}

export default function ProfilePage(){
  const {user,signOut}=useAuth();
  const {notify}=useNotifications();
  const {scans,loading,error,savedScanIdSet,likedScanIdSet,importantScanIdSet}=useScans();
  const [name,setName]=useState(()=>loadUserPreferences().displayName || user?.user_metadata?.full_name || accountLabel(user));
  const [draft,setDraft]=useState(null);
  const groups=[
    ['all','All scans',Clock,'violet',null],
    ['saved','Saved',Bookmark,'blue',savedScanIdSet],
    ['liked','Liked',Heart,'pink',likedScanIdSet],
    ['important','Important',Star,'gold',importantScanIdSet],
  ];

  const saved=scans.filter(scan=>savedScanIdSet.has(scan.id||scan.scanId));
  const days=new Set(scans.filter(scan=>Number.isFinite(Date.parse(scan.createdAt))).map(scan=>new Date(scan.createdAt).toDateString())).size;
  const avatar=user?.user_metadata?.avatar_url;
  function save(e){
    e.preventDefault();
    if(!draft?.trim()) return;
    const next=saveUserPreferences({displayName:draft.trim()});
    setName(next.displayName);
    setDraft(null);
    notify({title:'Profile updated',type:'success'});
  }

  return <>
    <div className="account-page prism-profile">
      <section className="explorer">
        <div className="portrait">{avatar?<img src={avatar} referrerPolicy="no-referrer" alt=""/>:initials(name)}</div>
        <div><h1>{name}</h1>
          <span><Sparkles size={15}/> Luminous Explorer</span>
          <button onClick={()=>setDraft(name)}><Pencil size={14}/> Edit Profile</button>
          {user && <small>{accountLabel(user)}{user.isLocal?' · Local account':''}</small>}
        </div>
      </section>
      <section className="account-glass explorer-stats">
        {[[ScanLine,scans.length,'Total scans'],[Sparkles,saved.length,'Saved'],[ChartNoAxesColumnIncreasing,days,'Days scanned']].map(([Icon,value,label])=>
          <div key={label}><Icon/><strong>{loading||error?'—':value}</strong><small>{label}</small></div>)}
      </section>
      <Link className="account-glass account-row discoveries" to="/history?tab=saved">
        <span className="discoveries-stack"><Bookmark/>{saved.filter(s=>s.imageUrl).slice(0,2).map(s=><img alt="" key={s.id||s.scanId} src={s.imageUrl}/>)}</span>
        <span className="account-copy"><strong>Saved Discoveries</strong><small>Your bookmarked objects, places and more.</small></span><ChevronRight/>
      </Link>
      <div className="account-glass profile-options">
        {[
          ['personal',Paintbrush,'Personalization','Interests and explanation style'],
          ['data',ShieldCheck,'Privacy and Data','Permissions, backups and reset'],
          ['',Settings,'App Settings','Camera, translations and audio'],
          ['storage',HardDrive,'Storage and Offline','Downloads, saved images and cache'],
        ].map(([path,Icon,title,desc])=><Link className="account-row" key={path} to={path?'/settings/'+path:'/settings'}>
          <span className="account-badge"><Icon/></span><span className="account-copy"><strong>{title}</strong><small>{desc}</small></span><ChevronRight/>
        </Link>)}
      </div>
      {!user && <section className="account-glass identity-invite">
        <h2>Your Luminous ID</h2>
        <p>Keep your scans and preferences separate. Guest scans stay in this tab.</p>
        <div><Link to="/auth?new" className="identity-primary">Create ID</Link><Link to="/auth">Sign in</Link></div>
      </section>}
      <Link className="account-glass account-row" to="/profile/intelligence">
        <span className="account-badge"><Star/></span>
        <span className="account-copy"><strong>Intelligence Center</strong><small>Thinking, memory and learning</small></span><ChevronRight/>
      </Link>
      <Learn key={currentOwner()} owner={currentOwner()}/>
      <section>
        <h2>Collections</h2>
        <div className="profile-grid">
          {groups.map(([tab,label,Icon,tone,ids])=>
            <Link key={tab} to={'/history?tab='+tab} className="account-glass" data-tone={tone}>
              <span className="account-badge"><Icon/></span>
              <strong>{loading?'…':ids?scans.filter(s=>ids.has(s.id||s.scanId)).length:scans.length}</strong>
              <span>{label}</span>
            </Link>)}
        </div>
      </section>
      <section>
        <div className="account-title"><h2>Recent scans</h2><Link to="/history">View all</Link></div>
        <div className="account-glass">
          {scans.slice(0,3).map(scan=>
            <Link key={scan.id||scan.scanId} to={'/results/'+(scan.id||scan.scanId)} state={{owner:currentOwner(),scan}} className="account-row">
              {scan.imageUrl ? <img src={scan.imageUrl} alt=""/> : <span className="account-badge"><ScanLine/></span>}
              <span className="account-copy"><strong>{scan.title}</strong><small>{scan.category}
                {scan.createdAt && ' · '+new Date(scan.createdAt).toLocaleDateString()}</small></span>
              <ChevronRight/>
            </Link>)}
          {!scans.length && <div className="profile-empty">
            <ScanLine size={28}/>
            <strong>{loading?'Loading scans…':error?'History is unavailable':'Your first scan starts here'}</strong>
            {!loading && <Link to="/"><Camera size={16}/> Open camera</Link>}
          </div>}
        </div>
      </section>
      {user && <button className="identity-logout" onClick={()=>signOut().catch(err=>notify({title:'Sign out failed',message:err.message,type:'error'}))}>Sign out</button>}
    </div>
    <Modal open={draft!==null} title="Edit profile" onClose={()=>setDraft(null)}>
      <form className="account-edit" onSubmit={save}>
        <label>Display name<input autoFocus className="input-field" value={draft??''} maxLength={40}
          onChange={e=>setDraft(e.target.value)} required /></label>
        <button type="submit" className="btn btn-primary" disabled={!draft?.trim()}>Save name</button>
      </form>
    </Modal>
  </>;
}
