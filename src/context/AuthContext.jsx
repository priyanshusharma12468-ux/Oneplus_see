import {cleanScanCache} from '../utils/localScans.js';
import { Fragment, useEffect, useState } from 'react';
import { setAuthTokenGetter } from '../services/apiClient.js';
import { authService } from '../services/authService.js';
import { localLogin, restoreLocal, endLocal } from '../services/localAccount.js';
import { supabase } from '../services/supabaseClient.js';
import { setOwner } from '../utils/identity.js';
import { applyPreferenceEffects, loadUserPreferences } from '../utils/preferences.js';
import { AuthContext } from './authContextValue.js';

export function AuthProvider({children}) {
  const [session,setSession]=useState(null);
  const [ready,setReady]=useState(false);
  function activate(next){
    setOwner(next?.user.id, next?.localGuestToken);
    setAuthTokenGetter(async()=>next?.access_token || null);
    applyPreferenceEffects(loadUserPreferences());
    cleanScanCache();
    setSession(next);
    setReady(true);
  }
  useEffect(()=>{
    if(!supabase) {
      const timer=setTimeout(()=>activate(restoreLocal()),0);
      return ()=>clearTimeout(timer);
    }
    const {data}=supabase.auth.onAuthStateChange((_event,next)=>activate(restoreLocal() || next));
    return ()=>data.subscription.unsubscribe();
  },[]);
  async function authenticate(mode,values,local){
    if(local) return activate(await localLogin(mode,values));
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
