import {useLayoutEffect,useMemo,useState} from 'react';
import {ThemeContext} from './themeContextValue.js';
import {loadUserPreferences,saveUserPreferences,applyPreferenceEffects} from '../utils/preferences.js';
import {useAuth} from './authContextValue.js';
import {useEffect} from 'react';

export function ThemeProvider({children}){
  const {user}=useAuth();
  const [theme,set]=useState(()=>loadUserPreferences().theme);
  useLayoutEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)');
    function refresh(){const p=loadUserPreferences();set(p.theme);applyPreferenceEffects(p)}
    function onChange(e){set(e.detail.theme)}
    refresh();
    media.addEventListener?.('change',refresh);
    window.addEventListener('osee-prefs-changed',onChange);
    return ()=>{window.removeEventListener('osee-prefs-changed',onChange);media.removeEventListener?.('change',refresh)};
  },[]);
  useEffect(()=>{
    if(!user||user.isLocal)return;
    let stop,done=false;
    import('../personal/sync.js').then(m=>{if(!done)stop=m.startSync(user.id)});
    return ()=>{done=true;stop?.()};
  },[user]);
  const value=useMemo(()=>({theme,setTheme:theme=>saveUserPreferences({theme})}),[theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
