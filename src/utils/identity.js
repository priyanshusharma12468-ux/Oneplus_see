let owner='';
let guest='';
let localGuest='';
export function guestId(){
  if(localGuest) return localGuest;
  if(guest) return guest;
  try { guest=sessionStorage.getItem('luminous.guest'); } catch { /* memory only */ }
  if(!guest || !/^[a-f0-9]{64}$/.test(guest)){
    guest=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
    try {sessionStorage.setItem('luminous.guest',guest);} catch { /* memory only */ }
  }
  return guest;
}
export function setOwner(id, localToken){
  owner=id||'';
  localGuest=localToken || '';
}
export function currentOwner(){return owner || 'guest:'+guestId();}
export function personalStorage(){return owner?window.localStorage:window.sessionStorage;}
export function scoped(key){return key+':'+currentOwner();}
export function accountLabel(user){
  return user?.app_metadata?.luminous_id || user?.email || 'Guest';
}
