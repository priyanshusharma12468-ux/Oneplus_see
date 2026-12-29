import {useAuth} from '../context/authContextValue.js';
import {accountLabel} from '../utils/identity.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {Settings,ShieldCheck,BookOpen,ChevronRight,Pencil} from 'lucide-react';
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
  const [name,setName]=useState(()=>loadUserPreferences().displayName || user?.user_metadata?.full_name || accountLabel(user));
  const [draft,setDraft]=useState(null);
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
          <button onClick={()=>setDraft(name)}><Pencil size={14}/> Edit Profile</button>
          {user && <small>{accountLabel(user)}{user.isLocal?' · Local account':''}</small>}
        </div>
      </section>
      <section className="account-glass">
        {[[Settings,'Settings','/settings'],[ShieldCheck,'Privacy and data','/settings/data'],[BookOpen,'Help and tutorials','/guide']].map(([Icon,label,to])=>
          <Link key={to} className="account-row" to={to}><Icon size={19}/><span className="account-copy">{label}</span><ChevronRight/></Link>)}
      </section>
      {!user && <section className="account-glass identity-invite">
        <h2>Your Luminous ID</h2>
        <p>Keep your scans and preferences separate. Guest scans stay in this tab.</p>
        <div><Link to="/auth?next=/profile" className="identity-primary">Sign in or create account</Link></div>
      </section>}
      {user&&!user.isLocal&&<Link className="identity-primary" to="/library/cloud">Open my library</Link>}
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
