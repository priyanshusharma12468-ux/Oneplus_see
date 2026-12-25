import {lazy,Suspense,useEffect,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {useAuth} from '../context/authContextValue.js';
import {first,hydrate,read,save} from './progress.js';

const Welcome=lazy(()=>import('./Welcome.jsx'));
export default function Offer(){
  const {user}=useAuth();
  const {pathname,search}=useLocation();
  const eligible=['/home','/','/profile'].includes(pathname)&&!search;
  const [open,show]=useState(false);
  const [ready,setReady]=useState(!user);
  useEffect(()=>{
    let stopped=false;
    hydrate(user).catch(()=>{}).finally(()=>{if(!stopped)setReady(true)});
    return ()=>{stopped=true};
  },[user]);
  useEffect(()=>{
    if(!eligible||!ready)return;
    const timer=setTimeout(()=>{
      if(!first(user,read(user)))return;
      // Carry only the completion flag from this tab at registration.
      if(user){
        try{
          if(sessionStorage.getItem('guide-finished')&&read(null).completed){
            save(user,{offered:true,started:true,completed:true});sessionStorage.removeItem('guide-finished');return;
          }
        }catch{/* unavailable */}
      }
      save(user,{offered:true});show(true);
    },0);
    return ()=>clearTimeout(timer);
  },[user,eligible,ready]);
  useEffect(()=>{
    if(eligible||!open)return;
    const timer=setTimeout(()=>show(false),0);
    return ()=>clearTimeout(timer);
  },[eligible,open]);
  return open&&eligible?<Suspense fallback={null}><Welcome close={()=>show(false)}/></Suspense>:null;
}

export function Hint({id,children}){
  const {user}=useAuth();
  const [hidden,hide]=useState(()=>read(user).hints.includes(id));
  if(hidden)return null;
  return <aside className="guide-tip">{children}<button type="button" aria-label="Dismiss tip" onClick={()=>{
    hide(true);save(user,{hints:[...read(user).hints,id]});
  }}>Got it</button></aside>;
}
