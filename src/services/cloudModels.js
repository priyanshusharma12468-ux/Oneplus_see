import {currentOwner} from '../utils/identity.js';
import {supabase} from './supabaseClient.js';

export function cloudOwner(){
  const id=currentOwner();
  return supabase && !id.includes(':')?id:null;
}
function storage(owner){
  if(!owner || owner!==cloudOwner())throw new Error('Online session required.');
  return supabase.storage.from('luminous-models');
}
export async function recordModel(owner,job,status,blob){
  const bucket=storage(owner);
  if(blob){
    const result=await bucket.upload(owner+'/'+job+'.glb',blob,{contentType:'model/gltf-binary',upsert:true});
    if(result.error)throw result.error;
  }
  if(owner!==cloudOwner())throw new Error('Online session changed.');
  const {error}=await supabase.from('model_jobs').upsert({owner_id:owner,job,status});
  if(error)throw error;
}
export async function latestModel(owner,signal){
  const bucket=storage(owner);
  const {data,error}=await supabase.from('model_jobs').select('job').eq('owner_id',owner)
    .eq('status','ready').order('created_at',{ascending:false}).limit(1).abortSignal(signal).maybeSingle();
  if(error || !data)throw new Error('No saved model found.');
  const signed=await bucket.createSignedUrl(owner+'/'+data.job+'.glb',60);
  if(signed.error)throw signed.error;
  const response=await fetch(signed.data.signedUrl,{signal,cache:'no-store',credentials:'omit'});
  if(!response.ok)throw new Error('Model unavailable.');
  const blob=await response.blob();
  if(owner!==cloudOwner() || signal?.aborted)throw new Error('Online session changed.');
  return blob;
}
