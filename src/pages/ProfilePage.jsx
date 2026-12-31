import {GuestUsage} from '../components/GuestAccess.jsx';
import {useAuth} from '../context/authContextValue.js';
import {accountLabel,currentOwner} from '../utils/identity.js';
import {profilePhoto,saveProfilePhoto} from '../utils/profilePhoto.js';
import { useRef, useState } from 'react';
import {Camera} from 'lucide-react';
import { Link } from 'react-router-dom';
import {Settings,ShieldCheck,ChevronRight,Pencil,User,Mail,Lock,LogOut,Download,Bookmark} from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications.js';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';
import { Modal } from '../components/Modal.jsx';
import '../styles/account.css';

import {AccountHead,Avatar,SettingLink} from '../components/SettingsViews.jsx';

function ProfilePhoto({user,name}){
  const input=useRef(null);
  const [photo,setPhoto]=useState(profilePhoto);
  const [preview,setPreview]=useState(null);
  const [busy,setBusy]=useState(false);
  const {notify}=useNotifications();
  const owner=currentOwner();
  async function choose(event){
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file)return;
    if(!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)||file.size>10*1024*1024){
      notify({type:'error',title:'Choose a photo up to 10 MB',message:'Try a JPEG, PNG or WebP image.'});
      return;
    }
    setBusy(true);
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();
      image.src=url;
      await image.decode();
      const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h);
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=Math.min(320,side);
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#eef2fa';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,canvas.width,canvas.height);
      if(owner===currentOwner())setPreview(canvas.toDataURL('image/jpeg',.88));
    }catch{
      notify({type:'error',title:'Couldn’t open this photo',message:'Try a JPEG or PNG instead.'});
    }finally{
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }
  function apply(){
    if(owner!==currentOwner())return;
    try{
      saveProfilePhoto(preview);
      setPhoto(preview);
      setPreview(null);
      notify({type:'success',title:preview?'Profile photo updated':'Profile photo removed'});
    }catch{
      notify({type:'error',title:'Couldn’t update your photo',message:'Check your browser storage and try again.'});
    }
  }
  const action=photo||user?.user_metadata?.avatar_url?'Change photo':'Add photo';
  return <>
    <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={choose}/>
    <button type="button" className="photo-picker" disabled={busy} onClick={()=>input.current.click()}>
      <Avatar name={name} user={user} photo={photo}/>
      <Camera size={17}/>{busy?'Preparing…':action}
    </button>
    {photo&&<button type="button" className="photo-remove" disabled={busy} onClick={()=>setPreview('')}>Remove photo</button>}
    {preview!==null&&<Modal open title={preview?'Preview photo':'Remove photo?'} onClose={()=>setPreview(null)}>
      <div className="photo-preview">
        {preview&&<img src={preview} alt="Profile photo preview"/>}
        <p>{preview?(user?'Saved in this browser for your account.':'Saved for this guest session only.'):'Your previous avatar will be shown again.'}</p>
        <button className="btn btn-primary" onClick={apply}>{preview?'Use photo':'Remove photo'}</button>
        <button className="btn btn-secondary" onClick={()=>setPreview(null)}>Cancel</button>
      </div>
    </Modal>}
  </>;
}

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
        <ProfilePhoto key={currentOwner()} name={name} user={user}/>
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
