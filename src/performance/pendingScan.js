import {currentOwner} from '../utils/identity.js';
import {loadUserPreferences} from '../utils/preferences.js';

function permitted(){
  const p=loadUserPreferences();
  return p.restoreActivity&&p.restoreDrafts&&!p.privateSession&&p.cacheExplanations;
}
// A single short-lived recovery slot per owner. Only store photos on explicit
// scan submission, and never auto-submit an interrupted POST after restart.
export async function pendingScan(action='read',value,owner=currentOwner()){
  if(!globalThis.indexedDB)return;
  try{
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('luminous-pending',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('scans');
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    });
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('scans','readwrite'),s=tx.objectStore('scans');
      const cursor=s.openCursor();
      cursor.onsuccess=()=>{
        const row=cursor.result;
        if(row){
          if(row.key!==owner&&row.value.expires<=Date.now())row.delete();
          row.continue();
        }
      };
      const r=s.get(owner);
      let result;
      r.onsuccess=()=>{
        if(action==='clear'||(owner===currentOwner()&&!permitted())){s.delete(owner);return}
        if(owner!==currentOwner())return;
        const item=r.result;
        if(action==='save')s.put({...value,expires:Date.now()+3600000},owner);
        else if(item?.expires>Date.now()){
          if(action==='read')result=item;
          if(item.id===value?.id){
            if(action==='remove')s.delete(owner);
            if(action==='link')s.put({...item,scanId:value.scanId},owner);
          }
        }else if(item)s.delete(owner);
      };
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error);
      db.close();
    });
  }catch{/* Optional storage may be unavailable. */}
}
