import {metrics} from './engine.js';
import {currentOwner} from '../utils/identity.js';

const queue=[];
let active;
const cancelled=()=>new DOMException('Superseded','AbortError');
async function drain(){
  if(active || !queue.length)return;
  const task=active=queue.shift();
  const start=performance.now();
  try{
    if(task.owner!==currentOwner() || task.controller.signal.aborted)throw cancelled();
    metrics.ai=1;
    const value=await task.run(task.controller.signal);
    if(task.owner!==currentOwner() || task.controller.signal.aborted)throw cancelled();
    task.resolve(value);
  }catch(error){task.reject(error);}
  finally{
    task.detach();
    metrics.latency=Math.round(performance.now()-start);
    metrics.ai=0;
    active=null;
    drain();
  }
}
export function schedule(run,signal,live=false){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted || (live && document.hidden))return reject(cancelled());
    const controller=new AbortController();
    const abort=()=>{
      controller.abort();
      const i=queue.indexOf(task);
      if(i>=0){queue.splice(i,1);task.detach();reject(cancelled());}
    };
    const hidden=()=>{if(document.hidden)abort();};
    const task={owner:currentOwner(),run,controller,live,resolve,reject,abort,detach(){
      signal?.removeEventListener('abort',abort);
      if(live)document.removeEventListener('visibilitychange',hidden);
    }};
    signal?.addEventListener('abort',abort,{once:true});
    if(live)document.addEventListener('visibilitychange',hidden);
    if(active?.live)active.abort();
    queue.find(t=>t.live)?.abort();
    queue.push(task);
    drain();
  });
}

const pending=new Map();
export function coalesce(key,run){
  const id=currentOwner()+'|'+key;
  if(!pending.has(id))pending.set(id,Promise.resolve().then(run).finally(()=>pending.delete(id)));
  return pending.get(id);
}
