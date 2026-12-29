import {currentOwner,personalStorage,scoped} from '../utils/identity.js';

export function readList(name){
  try{
    const data=JSON.parse(personalStorage().getItem(scoped(name)));
    return Array.isArray(data)?data:[];
  }catch{return []}
}
export function writeList(name,data,owner){
  if(owner!==currentOwner())throw Error('Account changed');
  personalStorage().setItem(scoped(name),JSON.stringify(data));
}
const foldersKey='luminous.folders.v1';
export const folders=()=>readList(foldersKey).filter(f=>typeof f?.name==='string'&&Array.isArray(f.items));
export function storeFolders(next,owner,remote=false){
  if(next.length>100)throw Error('Remove a collection before adding another.');
  const names=new Set(next.map(f=>f.name.trim().toLowerCase()));
  if(names.has('')||names.size!==next.length)throw Error('Choose a unique collection name.');
  writeList(foldersKey,next,owner);
  if(!remote&&window.dispatchEvent){
    personalStorage().setItem(scoped('luminous.folderDirty'),'1');
    window.dispatchEvent(new Event('luminous-folders'));
  }
}
export function membership(list,key,ids){
  return list.map(f=>{
    const items=f.items.filter(k=>k!==key);
    if(ids.includes(f.id))items.unshift(key);
    return {...f,items,cover:items.includes(f.cover)?f.cover:null};
  });
}
export function expireLabel(end,now){
  if(!end||end<=now||end-now>3*86400000)return '';
  const hours=Math.ceil((end-now)/3600000);
  if(hours<=24)return 'Expires in '+hours+'h';
  return hours<=48?'Expires tomorrow':'Expires in 3 days';
}
export function matches(row,term,list){
  const text=[row.title,row.type,row.detail,row.collection,...list.filter(f=>f.items.includes(row.key)).map(f=>f.name)].join(' ').toLowerCase();
  return term.toLowerCase().trim().split(/\s+/).every(t=>text.includes(t));
}
export function saveOrder(key,id,owner){
  const old=readList(key);
  const next=old.includes(id)?old.filter(x=>x!==id):[id,...old];
  writeList(key,next,owner);
  return next;
}
