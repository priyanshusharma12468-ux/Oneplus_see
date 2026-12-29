import {apiFetch} from './apiClient.js';
import {currentOwner} from '../utils/identity.js';
import {setScanCollectionFlag} from '../utils/scanCollections.js';
import {loadLocalScans,upsertLocalScan} from '../utils/localScans.js';

export async function changeFlag(kind,row,bucket,value){
  const owner=currentOwner();
  const id=row.scanId||row.id;
  const local=kind==='scan'&&loadLocalScans().find(s=>s.id===id);
  let patch;
  try{
    patch=await apiFetch('/api/library/'+kind+'/'+encodeURIComponent(id),{
      method:'POST',body:JSON.stringify({bucket,value,revision:row.revision??local?.revision??0})
    });
  }catch(err){
    if(kind!=='scan'||(!owner.startsWith('guest:')&&!owner.startsWith('local:')&&!row.shoppingProducts)||(!local&&!row.shoppingProducts)||err.status!==404)throw err;
    patch={local:true,expiresAt:value?null:Date.now()+604800000};
  }
  if(!patch)throw Error('Library unavailable. Please retry.');
  if(currentOwner()!==owner)throw Error('Account changed');
  if(kind==='scan'){
    setScanCollectionFlag(id,bucket,value);
    const stored=!row.metadataOnly&&upsertLocalScan({...row,flags:patch.flags||{...row.flags,[bucket]:value},revision:patch.revision,expiresAt:patch.expiresAt});
    if(patch.local&&!stored){
      setScanCollectionFlag(id,bucket,!value);
      throw Error("Could not store this scan. Check device storage and try again.");
    }
  }
  return patch;
}
