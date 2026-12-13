import {useAuth} from '../context/authContextValue.js';
import {accountLabel,currentOwner} from '../utils/identity.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bookmark, Camera, ChevronRight, Clock, Heart, Pencil, ScanLine, Star } from 'lucide-react';
import { useScans } from '../hooks/useScans.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { Modal } from '../components/Modal.jsx';
import '../styles/account.css';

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
    ['all','All scans',Clock,'violet',null],
    ['saved','Saved',Bookmark,'blue',savedScanIdSet],
    ['liked','Liked',Heart,'pink',likedScanIdSet],
    ['important','Important',Star,'gold',importantScanIdSet],
  ];

  function save(e){
    e.preventDefault();
    if(!draft?.trim()) return;
    const next=saveUserPreferences({displayName:draft.trim()});
    setName(next.displayName);
    setDraft(null);
    notify({title:'Profile updated',type:'success'});
  }

  return <>
    <div className="account-page">
      <header className="account-header">
        <Link className="account-icon" to="/" aria-label="Back to scanner"><ArrowLeft/></Link>
        <h1>Profile</h1>
        <Link to="/settings">Settings <ChevronRight size={15}/></Link>
      </header>
      <section className="profile-identity account-glass">
        <div className="profile-avatar" aria-hidden="true">{initials(name)}</div>
        <h2>{name}</h2>
        <span className="identity-handle">{user?accountLabel(user):'Guest session · This tab only'}</span>
        {user?.isLocal && <small className="identity-handle">Local account · This browser only</small>}
        <button onClick={()=>setDraft(name)}><Pencil size={14}/> Edit name</button>
      </section>
      {!user && <section className="account-glass identity-invite">
        <h2>Your Luminous ID</h2>
        <p>Keep your scans and preferences separate. Guest scans stay in this tab.</p>
        <div><Link to="/auth?new" className="identity-primary">Create ID</Link><Link to="/auth">Sign in</Link></div>
      </section>}
      <Link className="account-glass account-row" to="/settings/personal">
        <span className="account-badge"><Star/></span>
        <span className="account-copy"><strong>Personal Intelligence</strong><small>Interests and explanation style</small></span><ChevronRight/>
      </Link>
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
