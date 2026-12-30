import {GuestUsage} from '../components/GuestAccess.jsx';
import {useAuth} from '../context/authContextValue.js';
import {accountLabel} from '../utils/identity.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {Settings,ShieldCheck,ChevronRight,Pencil,User,Mail,Lock,LogOut,Download,Bookmark} from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.js';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { Modal } from '../components/Modal.jsx';
import '../styles/account.css';

import {AccountHead,Avatar,SettingLink} from '../components/SettingsViews.jsx';

export default function ProfilePage(){
  const {user,signOut}=useAuth();
  const {notify}=useNotifications();
  const [name,setName]=useState(()=>loadUserPreferences().displayName || user?.user_metadata?.full_name || accountLabel(user));
  const [draft,setDraft]=useState(null);
  const email=user?.email&&!user.email.endsWith('.invalid')?user.email:'';
  const method=!user?'Guest session':user.isLocal?'Local ID':user.app_metadata?.luminous_id?'Luminous ID':'Email';

  function save(e){
    e.preventDefault();
    if(!draft?.trim()) return;
    const next=saveUserPreferences({displayName:draft.trim()});
    setName(next.displayName);
    setDraft(null);
    notify({title:'Profile updated',type:'success'});
  }

  return <>
    <div className="account-page prism-profile pref-page">
      <AccountHead title="Account" to="/settings"/>
      <section className="account-glass pref-identity">
        <Avatar name={name} user={user}/>
        <h2>{name}</h2>
        {user&&<p>{accountLabel(user)}</p>}
        {email&&user.email_confirmed_at&&<small><ShieldCheck size={15}/> Verified email</small>}
        <button className="identity-primary" onClick={()=>setDraft(name)}><Pencil size={16}/> Edit profile</button>
      </section>
      <GuestUsage/>
      <section><h2>Personal information</h2><div className="account-glass">
        <button className="account-row" onClick={()=>setDraft(name)}><span className="account-badge" data-tone="violet"><User/></span><span className="account-copy">Display name<small>{name}</small></span><ChevronRight/></button>
        {email&&<div className="account-row"><span className="account-badge" data-tone="blue"><Mail/></span><span className="account-copy">Email address<small>{email}</small></span></div>}
      </div></section>
      <section><h2>Security & account</h2><div className="account-glass">
        <div className="account-row"><span className="account-badge" data-tone="green"><Lock/></span><span className="account-copy">Login method<small>{method}</small></span></div>
        <SettingLink id="sync"/>
        <SettingLink item={['/settings/data','Privacy & export',Download,'blue','Manage access and export scan history']}/>
        <SettingLink item={['/settings','Settings',Settings,'pink','Manage your preferences']}/>
        <SettingLink id="help"/>
      </div></section>
      {!user && <section className="account-glass identity-invite">
        <h2>Your Luminous ID</h2>
        <p>Keep your scans and preferences separate. Guest scans stay in this tab.</p>
        <div><Link to="/auth?next=/profile" className="identity-primary">Sign in or create account</Link></div>
      </section>}
      {user&&!user.isLocal&&<Link className="identity-primary" to="/library/cloud"><Bookmark size={17}/>Open my library</Link>}
      {user && <button className="identity-logout account-glass" onClick={()=>signOut().catch(err=>notify({title:'Sign out failed',message:err.message,type:'error'}))}><LogOut size={17}/> Sign out</button>}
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
