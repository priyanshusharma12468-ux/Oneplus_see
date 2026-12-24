import {cached} from '../performance/cache.js';
import {apiFetch} from '../services/apiClient.js';
import {currentOwner} from '../utils/identity.js';
const jobs=new Map();
export function load(path,body,signal){
  const key=JSON.stringify([currentOwner(),path,body]);
  let job=jobs.get(key);
  if(!job){
    const controller=new AbortController();
    job={controller,count:0};
    jobs.set(key,job);
    const send=()=>apiFetch('/api/learn'+path,{method:'POST',body:JSON.stringify(body),signal:controller.signal});
    job.promise=(body.task==='visual'?cached([key],send,600000):send())
      .finally(()=>{if(jobs.get(key)===job)jobs.delete(key);});
  }
  job.count++;
  signal.addEventListener('abort',()=>{
    if(--job.count===0)queueMicrotask(()=>{
      if(!job.count&&jobs.get(key)===job){jobs.delete(key);job.controller.abort();}
    });
  },{once:true});
  return job.promise;
}
