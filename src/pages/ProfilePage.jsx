import {getApiBaseUrl} from '../services/apiClient.js';
import {UserButton} from '@clerk/react';
import {useAuth} from '../context/authContextValue.js';
import {accountLabel,currentOwner} from '../utils/identity.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Sparkles, ChartNoAxesColumnIncreasing, Bookmark, Camera, ChevronRight, Heart, Pencil, ScanLine, Star } from 'lucide-react';
import { useScans } from '../hooks/useScans.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { Modal } from '../components/Modal.jsx';
import '../styles/account.css';

function LinkAccount(){
  const {session,user}=useAuth();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function link(event){
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    setBusy(true);
    try{
      const {kind,name,password}=Object.fromEntries(new FormData(form));
      const route=kind==='email'?'login':'signin';
      if(!window.confirm('Link '+name+' to '+user.email+'? This will switch to the original scan history and preferences. Separate histories will not be merged.'))return;
      const proof=await fetch(getApiBaseUrl()+'/api/auth/'+route,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({[kind]:name,password})
      });
      form.reset();
      if(!proof.ok)throw Error();
      const {session:legacy}=await proof.json();
      const result=await fetch(getApiBaseUrl()+'/api/auth/link',{
        method:'POST',
        headers:{Authorization:'Bearer '+legacy.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({clerkToken:await session.getToken()})
      });
      if(!result.ok)throw Error();
      window.location.reload();
    }catch{setMessage('Could not link these accounts. Check both sign-ins and try again.');}
    finally{setBusy(false);}
  }
  return <section className="account-glass">
    <details><summary>Link original online account</summary>
      <form onSubmit={link} className="identity-panel">
        <label>Original sign-in<select name="kind"><option value="username">Username</option><option value="email">Email</option></select></label>
        <label>Original username or email<input name="name" autoComplete="username" required/></label>
        <label>Original password<input type="password" name="password" autoComplete="current-password" required/></label>
        <button className="btn" disabled={busy}>Verify and link</button>
      </form>
    </details>
    {message && <p role="status">{message}</p>}
  </section>;
}

function initials(name) {
  const words=String(name || 'Guest').trim().split(/\s+/);
  return (words.length>1 ? words[0][0]+words.at(-1)[0] : words[0].slice(0,2)).toUpperCase();
}

export default function ProfilePage(){
  const {user,signOut}=useAuth();
  const {notify}=useNotifications();
  const {scans,loading,error,savedScanIdSet,likedScanIdSet,importantScanIdSet}=useScans();
  const [name,setName]=useState(()=>loadUserPreferences().displayName || user?.user_metadata?.full_name || accountLabel(user));
  const [draft,setDraft]=useState(null);
  const groups=[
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
        {[[ScanLine,scans.length,'Total scans','blue'],[Sparkles,saved.length,'Saved','violet'],[ChartNoAxesColumnIncreasing,days,'Days scanned','green']].map(([Icon,value,label,tone])=>
          <div key={label}><Icon className="feature-icon" data-tone={tone}/><strong>{loading||error?'—':value}</strong><small>{label}</small></div>)}
      </section>
      <Link className="account-glass account-row discoveries" to="/history?tab=saved">
        <span className="discoveries-stack"><Bookmark/>{saved.filter(s=>s.imageUrl).slice(0,2).map(s=><img alt="" key={s.id||s.scanId} src={s.imageUrl}/>)}</span>
        <span className="account-copy"><strong>Saved Discoveries</strong><small>Your bookmarked objects, places and more.</small></span><ChevronRight/>
      </Link>
      <Link className="account-glass account-row" to="/shopping">
        <span className="account-badge" data-tone="green"><ShoppingBag/></span>
        <span className="account-copy"><strong>Smart Buying</strong><small>Research products and track prices</small></span><ChevronRight/>
      </Link>
      {!user && <section className="account-glass identity-invite">
        <h2>Your Luminous ID</h2>
        <p>Keep your scans and preferences separate. Guest scans stay in this tab.</p>
        <div><Link to="/auth?new" className="identity-primary">Create ID</Link><Link to="/auth">Sign in</Link></div>
      </section>}
      <section>
        <h2>Collections</h2>
        <div className="profile-grid profile-pair">
          {groups.map(([tab,label,Icon,tone,ids])=>
            <Link key={tab} to={'/history?tab='+tab} className="account-glass" data-tone={tone}>
              <span className="account-badge"><Icon/></span>
              <strong>{loading||error?'—':scans.filter(s=>ids.has(s.id||s.scanId)).length}</strong>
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
      {user?.canLink && <LinkAccount/>}
      {user?.isClerk && <div className="clerk-manage">Manage account <UserButton/></div>}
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
