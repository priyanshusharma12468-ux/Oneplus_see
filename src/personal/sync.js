import {supabase} from '../services/supabaseClient.js';
import {currentOwner,personalStorage,scoped} from '../utils/identity.js';
import {loadUserPreferences,saveUserPreferences} from '../utils/preferences.js';
import {sanitize,syncDecision} from '../../shared/personal.js';
import {cloudShopping,restoreShopping} from './activity.js';

export function startSync(owner){
  if(!supabase||owner!==currentOwner())return;
  const store=personalStorage(),key=scoped('luminous.sync.v1');
  let state={};
  try{state=JSON.parse(store.getItem(key))||{}}catch{/* New client */}
  let stopped=false,busy=false,timer,changed=0;
  const alive=()=>!stopped&&owner===currentOwner()&&loadUserPreferences().cloudSync&&!loadUserPreferences().privateSession;
  function persist(){try{store.setItem(key,JSON.stringify(state))}catch{/* Local only */}}
  function schedule(){clearTimeout(timer);timer=setTimeout(sync,850)}
  function local(event){
    if(!alive())return;
    const kind=event.type==='luminous-activity'?'shopping':'preferences';
    if(kind==='shopping'&&!cloudShopping()&&!state.shopping&&!state.pendingShopping)return;
    if(kind==='shopping')state.pendingShopping=true;
    else state.pendingPrefs=true;
    changed++;persist();schedule();
  }
  function status(message){window.dispatchEvent(new CustomEvent('luminous-sync-status',{detail:message}))}
  async function sync(){
    if(!alive()||busy)return;
    busy=true;
    const generation=changed;
    try{
      const db=()=>supabase.from('luminous_personal');
      const {data,error}=await db().select('kind,revision,payload').eq('owner_id',owner).eq('version',1);
      if(error)throw error;
      if(!alive()||changed!==generation)return;
      for(const kind of ['preferences','shopping']){
        const remote=data.find(r=>r.kind===kind);
        const pending=kind==='shopping'?'pendingShopping':'pendingPrefs';
        const action=syncDecision(remote,state[kind],state[pending]);
        if(action==='pull'){
          if(kind==='preferences'){const prefs=sanitize(remote.payload);delete prefs.privateSession;saveUserPreferences(prefs,true);}
          else if(loadUserPreferences().restoreDrafts&&loadUserPreferences().restoreActivity)restoreShopping(remote.payload);
          state[kind]=remote.revision;state[pending]=false;persist();
          continue;
        }
        if(action==='skip')continue;
        const payload=kind==='preferences'?sanitize(loadUserPreferences()):cloudShopping();
        if(kind==='preferences')delete payload.privateSession;
        if(!remote&&!payload)continue;
        const op=remote?db().update({payload}).eq('owner_id',owner).eq('kind',kind).eq('revision',remote.revision)
          :db().insert({owner_id:owner,kind,payload});
        const result=await op.select('revision').single();
        if(!alive())return;
        if(result.error)throw result.error;
        state[kind]=result.data.revision;
        if(generation!==changed){persist();return}
        state[pending]=false;persist();
      }
      window.dispatchEvent(new Event('luminous-synced'));
      status('Synced');
    }catch{if(alive())status('Saved locally · sync unavailable. Retry when connected.')}
    finally{busy=false;if(changed!==generation&&alive())schedule()}
  }
  const events={'luminous-activity':local,'luminous-local-preferences':local,online:sync,'luminous-retry':sync,focus:schedule};
  for(const [key,fn] of Object.entries(events))window.addEventListener(key,fn);
  sync();
  return ()=>{stopped=true;clearTimeout(timer);for(const [key,fn] of Object.entries(events))window.removeEventListener(key,fn)};
}
