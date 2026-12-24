import {ClerkProvider,useSession,useClerk} from '@clerk/react';
import {getApiBaseUrl} from '../services/apiClient.js';
import {cleanScanCache} from '../utils/localScans.js';
import { Fragment, useEffect, useRef, useState } from 'react';
import { setAuthTokenGetter } from '../services/apiClient.js';
import { authService } from '../services/authService.js';
import { localLogin, restoreLocal, endLocal } from '../services/localAccount.js';
import { supabase, loadClient, needsCloudSession } from '../services/supabaseClient.js';
import { setOwner } from '../utils/identity.js';
import { applyPreferenceEffects, loadUserPreferences } from '../utils/preferences.js';
import { AuthContext } from './authContextValue.js';

const key=import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
export function AuthProvider({children}){
  return key ? <ClerkProvider publishableKey={key} afterSignOutUrl="/profile">
    <SessionBridge>{children}</SessionBridge>
  </ClerkProvider> : <LegacyProvider>{children}</LegacyProvider>;
}

function SessionBridge({children}){
  const {session}=useSession();
  if(!session)return <LegacyProvider>{children}</LegacyProvider>;
  return <OnlineProvider key={session.id} session={session}>{children}</OnlineProvider>;
}

function OnlineProvider({session,children}){
  const {signOut}=useClerk();
  const [user,setUser]=useState(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function activate(){
      const token=await session.getToken();
      const response=await fetch(getApiBaseUrl()+'/api/auth/session',{
        headers:{Authorization:'Bearer clerk:'+token},signal:controller.signal
      });
      if(!response.ok)throw Error('Session unavailable');
      const {id,canLink}=await response.json();
      if(controller.signal.aborted)return;
      if(!id)throw Error('No account returned');
      setOwner(id);
      setAuthTokenGetter(async()=>{
        const current=await session.getToken();
        return current?'clerk:'+current:null;
      });
      applyPreferenceEffects(loadUserPreferences());
      setUser({id,canLink,isClerk:true,email:session.user.primaryEmailAddress?.emailAddress,
        user_metadata:{full_name:session.user.fullName,avatar_url:session.user.imageUrl}});
    }
    activate().catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[session]);
  if(failed)return <main className="identity-screen"><section className="identity-panel">
    <p>Could not verify this session. Check your connection and try again.</p>
    <button onClick={()=>location.reload()}>Retry</button>
    <button onClick={()=>signOut()}>Sign out</button>
  </section></main>;
  if(!user)return <p role="status">Opening your account...</p>;
  return <AuthContext.Provider value={{user,session,isAuthenticated:true,signOut:()=>signOut()}}>
    {children}
  </AuthContext.Provider>;
}

function LegacyProvider({children}) {
  const [session,setSession]=useState(null);
  const [ready,setReady]=useState(false);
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
        subscription=client.auth.onAuthStateChange((_event,next)=>activate(restoreLocal() || next)).data.subscription;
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
      const email=values.email.trim();
      const {error}=values.token
        ? await supabase.auth.verifyOtp({email,token:values.token.trim(),type:'email'})
        : await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:true}});
      if(error) throw error;
      return;
    }
    const result=mode==='email' ? await authService.signIn(values) : await authService.username(mode,values);
    if(!supabase) activate({...result.session,user:result.user});
  }
  async function signOut(){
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
  return <AuthContext.Provider value={{user,session,isAuthenticated:Boolean(user),authenticate,signOut}}>
    {ready && <Fragment key={user?.id || 'guest'}>{children}</Fragment>}
  </AuthContext.Provider>;
}
