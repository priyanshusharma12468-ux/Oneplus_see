import {currentOwner} from '../utils/identity.js';
import {loadUserPreferences} from '../utils/preferences.js';

const limit=12*1024*1024;
let connection,epoch=0;
function open(){
  if(!connection)connection=new Promise((resolve,reject)=>{
    const req=indexedDB.open('luminous-derived-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'id'});
    req.onsuccess=()=>{
      req.result.onversionchange=()=>{req.result.close();connection=null;};
      resolve(req.result);
    };
    req.onerror=()=>reject(req.error);
  });
  return connection;
}
async function operation(fn){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('items','readwrite');
    const store=tx.objectStore('items');
    let result;
    const request=store.getAll();
    request.onsuccess=()=>{
      const entries=request.result.sort((a,b)=>b.time-a.time);
      let used=0;
      const valid=entries.filter(item=>{
        if(item.expires<Date.now() || used+item.size>limit){store.delete(item.id);return false;}
        used+=item.size;
        return true;
      });
      result=fn(store,valid,used);
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error);
  });
}
export function cacheBytes(clear=false){
  const owner=currentOwner();
  if(clear)epoch++;
  return operation((store,entries)=>{
    let bytes=0;
    for(const item of entries)if(item.owner===owner){
      if(clear)store.delete(item.id);
      else bytes+=item.size;
    }
    return bytes;
  }).catch(()=>null);
}
export async function fingerprint(parts){
  const bytes=await new Blob(parts).arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function cached(parts,load,ttl=86400000,replace=false,valid=()=>true){
  const owner=currentOwner(),version=epoch;
  if(owner.startsWith('guest:') || !globalThis.indexedDB || !globalThis.crypto?.subtle || !loadUserPreferences().cacheExplanations)return load();
  let id;
  try{
    id=owner+':'+await fingerprint(parts);
    const db=await open();
    const row=await new Promise((resolve,reject)=>{
      const req=db.transaction('items').objectStore('items').get(id);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    if(!replace && row && row.expires>Date.now() && valid(row.value) && currentOwner()===owner && version===epoch)return row.value;
  }catch{ id=null; }
  if(currentOwner()!==owner)throw new DOMException('Session changed','AbortError');
  const value=await load();
  if(!id || !value || value.persistence || value.job || owner!==currentOwner() || epoch!==version)return value;
  const size=value instanceof Blob?value.size:new Blob([JSON.stringify(value)]).size;
  if(size<limit)await operation((store,entries,used)=>{
    if(epoch!==version)return;
    for(const old of entries.reverse()){
      if(used+size<=limit)break;
      store.delete(old.id);used-=old.size;
    }
    const time=Date.now();
    store.put({id,owner,time,expires:time+ttl,size,value});
  }).catch(()=>{});
  return value;
}
