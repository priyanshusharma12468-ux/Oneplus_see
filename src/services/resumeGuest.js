import {apiFetch} from './apiClient.js';
import {currentOwner} from '../utils/identity.js';
import {upsertLocalScan} from '../utils/localScans.js';
import {takeLogin,queueEditor} from './guestAccess.js';

// A verified account starts with fresh React state. Replay at most once, without
// saving a blocked photo, prompt, bearer token or abort signal in browser storage.
export async function resumeGuest(next){
  const account=currentOwner();
  const pending=takeLogin();
  if(!pending||/^(guest|local):/.test(account))return {next};
  const {owner,action}=pending;
  if(owner.startsWith('guest:')){
    const key='osee_local_scans_v1:'+owner;
    try{
      await apiFetch('/api/guest/transfer',{method:'POST',headers:{'X-Luminous-Guest':owner.slice(6)}});
      if(account!==currentOwner())return {next:'/home'};
      const storage=globalThis.Capacitor?.getPlatform?.()==='android'?localStorage:sessionStorage;
      const rows=JSON.parse(storage.getItem(key)||'[]');
      if(rows.reverse().every(row=>upsertLocalScan(row)))storage.removeItem(key);
    }catch{
      return {next,error:'Signed in. Your guest history could not be transferred. Please retry your request.'};
    }
  }
  if(action?.path==='/api/smart-buy/research'){
    queueEditor(action);
    return {next:'/shopping'};
  }
  if(action?.body instanceof FormData && action.path.startsWith('/api/seethrough')){
    queueEditor(action);
    return {next:'/scan?mode=inside&idle=1&'+(action.path.endsWith('/mesh')?'advanced=1&saved=1':'fromScan=guest')};
  }
  if(!action||!['/api/scan','/api/chat'].includes(action.path))return {next};
  try{
    const {body,path}=action;
    const result=await apiFetch(path,{method:'POST',body});
    if(account!==currentOwner())return {next:'/home'};
    if(path==='/api/chat')return {next:'/chat/'+result.conversationId};
    const scan={...result,scanMode:body.get('mode')};
    upsertLocalScan(scan);
    return {next:'/results/'+result.scanId,state:{owner:account,scan,completed:true}};
  }catch{
    return {next,error:'Signed in. Your request could not be resumed. Please try again.'};
  }
}
