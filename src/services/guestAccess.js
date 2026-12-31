import {currentOwner} from '../utils/identity.js';

async function backendFetch(url,options){
  if(globalThis.Capacitor?.getPlatform?.()==='android'){
    const {androidFetch}=await import('./androidApi.js');
    return androidFetch(url,options);
  }
  return fetch(url,options);
}

let usage,loading,blocked,continuation,editor;
export function queueEditor(action){
  editor={action,owner:currentOwner(),until:Date.now()+120000};
}
export function takeEditor(path){
  if(editor?.action.path!==path)return;
  const item=editor;
  editor=null;
  if(item.owner===currentOwner()&&Date.now()<item.until)return item.action.body;
}
const subscribers=new Set();
export const snapshot=()=>usage;
export function subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn)}
function publish({scans,chats}){
  usage={scans,chats};
  subscribers.forEach(fn=>fn());
}

export function refreshUsage(base){
  if(!loading){
    const read=async()=>{
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),12000);
      try{
        const response=await backendFetch(base+'/api/guest',{credentials:'include',cache:'no-store',signal:controller.signal});
        const data=await response.json().catch(()=>null);
        if(!response.ok||!Number.isInteger(data?.scans)||!Number.isInteger(data?.chats)){
          const message=response.status===429?'Too many guest sessions. Try again later or sign in.':
            'Guest access is unavailable. Please try again later.';
          throw Object.assign(Error(message),{code:'GUEST_UNAVAILABLE',status:response.ok?503:response.status});
        }
        publish(data);
      }catch(error){
        if(controller.signal.aborted)throw Object.assign(Error('Guest access timed out. Please try again.'),{code:'GUEST_UNAVAILABLE',status:504});
        throw error;
      }finally{clearTimeout(timer);}
    };
    loading=(navigator.locks?navigator.locks.request('luminous-guest',read):read()).finally(()=>{loading=null});
  }
  return loading;
}

export function showLimit(detail,action){
  blocked=action;
  window.dispatchEvent(new CustomEvent('luminous-limit',{detail}));
}
export function dismissLimit(){blocked=null}
export function ensureLogin(){
  if(!continuation||continuation.until<Date.now())prepareLogin();
}
export function prepareLogin(){
  continuation={action:blocked,owner:currentOwner(),until:Date.now()+600000};
  blocked=null;
}
export function takeLogin(){
  const pending=continuation;
  continuation=null;
  return pending?.until>Date.now()?pending:null;
}

export async function guestFetch(base,path,options){
  const headers=new Headers(options.headers);
  if(!/^\/api\/(scan|chat|smart-buy|product-id|camera-translate|seethrough|simulation|agents\/run|live\/token)([/?]|$)/.test(path))return backendFetch(base+path,options);
  if(headers.has('Authorization')||!headers.has('X-Luminous-Guest')||options.method!=='POST')
    return backendFetch(base+path,options);
  const owner=currentOwner();
  if(!usage)await refreshUsage(base);
  if(owner!==currentOwner())throw Error('Account changed.');
  if(!headers.has('X-Request-Id'))headers.set('X-Request-Id',Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''));
  const send=()=>backendFetch(base+path,{...options,headers,credentials:'include'});
  let res=await send();
  if(res.status===401 && (await res.clone().json().catch(()=>null))?.error?.code==='GUEST_SESSION'){
    await refreshUsage(base);
    if(owner!==currentOwner())throw Error('Account changed.');
    res=await send();
  }
  if(owner!==currentOwner())return res;
  const counts=res.headers.get('X-Luminous-Usage');
  if(counts){
    const [scans,chats]=counts.split(',').map(Number);
    publish({scans:Math.max(usage.scans,scans),chats:Math.max(usage.chats,chats)});
  }
  if(res.status===403){
    const {error}=await res.clone().json().catch(()=>({}));
    if(error?.code==='GUEST_LIMIT'){
      if(error.details.kind!=='live')publish(error.details);
      showLimit(error.details.kind,{path:path.split('?')[0],body:options.body});
    }
  }
  return res;
}
