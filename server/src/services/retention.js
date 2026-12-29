import {memoryStore as db} from './memoryStore.service.js';

export const week=7*86400000;
const active=new Map();
export function generation(id){
  active.set(id,(active.get(id)||0)+1);
  return ()=>{const n=active.get(id)-1;if(n)active.set(id,n);else active.delete(id)};
}
export function protectedItem(flags){
  return !!(flags?.saved||flags?.liked||flags?.important||flags?.filed);
}
export function expires(row){
  if(protectedItem(row.flags))return null;
  return Math.max(Date.parse(row.updated_at||row.createdAt||row.created_at),row.releasedAt||0)+week;
}
export function referenced(id){
  for(const c of db.conversations.values()){
    if(c.scan_id===id||db.messages.get(c.id)?.some(m=>m.attachment_scan_id===id))return true;
  }
  return false;
}
// No awaits between checking ownership, version and applying a mutation in this store.
export function mark(row,bucket,value,now=Date.now()){
  const before=protectedItem(row.flags);
  row.flags={...row.flags,[bucket]:value};
  if(before&&!protectedItem(row.flags))row.releasedAt=now;
  row.revision=(row.revision||0)+1;
  return {flags:row.flags,revision:row.revision,expiresAt:expires(row)};
}
export function sweep(now=Date.now()){
  let chats=0,scans=0;
  for(const [id,c] of db.conversations){
    const end=expires(c);
    if(!active.has(id)&&end&&end<=now){
      db.messages.delete(id);
      db.conversations.delete(id);
      chats++;
    }
  }
  const kept=new Set([...db.savedItems.values()].map(x=>x.scan_id));
  for(const c of db.conversations.values()){
    kept.add(c.scan_id);
    for(const m of db.messages.get(c.id)||[])kept.add(m.attachment_scan_id);
  }
  for(const [id,s] of db.scans){
    const end=expires(s);
    if(s.status==='completed'&&end&&end<=now&&!kept.has(id)&&!active.has(id)){
      db.scans.delete(id);
      scans++;
    }
  }
  return {chats,scans};
}
export function scheduleRetention(){
  // In-memory records own inline bytes only. No external storage objects are removed.
  const timer=setInterval(()=>sweep(),15*60*1000);
  timer.unref();
  return timer;
}
