import {emailOtp,challenge} from '../services/emailOtp.js';
import {cleanScanCache} from '../utils/localScans.js';
import { Fragment, useEffect, useRef, useState } from 'react';
import { setAuthTokenGetter } from '../services/apiClient.js';
import { authService } from '../services/authService.js';
import { localLogin, restoreLocal, endLocal } from '../services/localAccount.js';
import { supabase, loadClient, needsCloudSession } from '../services/supabaseClient.js';
import { setOwner } from '../utils/identity.js';
import { applyPreferenceEffects, loadUserPreferences } from '../utils/preferences.js';
import { AuthContext } from './authContextValue.js';

export function AuthProvider({children}) {
  const [session,setSession]=useState(null);
  const [ready,setReady]=useState(false);
  const [delayed,setDelayed]=useState(false);
  const connect=useRef(null);
  function activate(next){
    setOwner(next?.user.id, next?.localGuestToken);
    setAuthTokenGetter(async()=>next?.access_token || null);
    applyPreferenceEffects(loadUserPreferences());

    setSession(next);
    setReady(true);
  }
  useEffect(()=>{
    let disposed=false,subscription;
    async function subscribe(){
      const client=await loadClient();
      if(!disposed && client && !subscription){
        subscription=client.auth.onAuthStateChange((event,next)=>{
          if(disposed)return;
          if(next&&event==='SIGNED_IN')challenge(null);
          activate(restoreLocal() || next);
        }).data.subscription;
      }
    }
    connect.current=subscribe;
    const storage=event=>{
      if(event.key?.endsWith('-auth-token') && !subscription && needsCloudSession())subscribe().catch(()=>{});
    };
    window.addEventListener('storage',storage);
    const timer=setTimeout(()=>{
      const local=restoreLocal();
      if(local || !needsCloudSession())activate(local);
      else subscribe().catch(()=>{if(!disposed)activate(null);});
    },0);
    return ()=>{
      disposed=true;clearTimeout(timer);
      window.removeEventListener('storage',storage);
      subscription?.unsubscribe();
    };
  },[]);
  useEffect(()=>{
    if(ready)return;
    const timer=setTimeout(()=>setDelayed(true),8000);
    return ()=>clearTimeout(timer);
  },[ready]);
  useEffect(()=>{
    if(!ready)return;
    if(window.requestIdleCallback){
      const task=window.requestIdleCallback(()=>cleanScanCache(),{timeout:4000});
      return ()=>window.cancelIdleCallback(task);
    }
    const timer=setTimeout(()=>cleanScanCache(),1200);
    return ()=>clearTimeout(timer);
  },[ready,session?.user.id]);
  async function authenticate(mode,values,local){
    if(local) return activate(await localLogin(mode,values));
    await connect.current();
    if(mode==='otp'){
      if(!supabase) throw Object.assign(new Error('Email login unavailable'),{code:'SUPABASE_NOT_CONFIGURED'});
      return emailOtp(supabase.auth,values);
    }
    const result=mode==='email' ? await authService.signIn(values) : await authService.username(mode,values);
    if(!supabase) activate({...result.session,user:result.user});
  }
  async function signOut(){
    challenge(null);
    if(session?.user.isLocal){
      endLocal();
      return activate(null);
    }
    if(supabase){
      const {error}=await supabase.auth.signOut({scope:'local'});
      if(error) throw error;
    }
    activate(null);
  }
  const user=session?.user;
  if(!ready)return <main className="luminous-boot" role="status">
    <img src="/favicon.svg" width="52" height="52" alt=""/>
    <strong>{delayed?'Still restoring your session':'Opening Luminous…'}</strong>
    {delayed&&<>
      <a href="/home">Try again</a>
      <button type="button" onClick={()=>activate(null)}>Continue as guest</button>
    </>}
  </main>;
  return <AuthContext.Provider value={{user,session,isAuthenticated:Boolean(user),authenticate,signOut}}>
    <Fragment key={user?.id || 'guest'}>{children}</Fragment>
  </AuthContext.Provider>;
}
