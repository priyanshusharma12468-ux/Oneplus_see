import {wrap, releaseProxy} from 'comlink';
import {trackWorker} from './engine.js';

// One heavy job at a time. Leave cores free for the preview and existing vision workers.
export function createWorkerManager(create, {idleMs=12000, timeoutMs=15000, capacity=2}={}) {
  const queue=[];
  let active, worker, api, idle, retryAt=0;

  function stop(){
    clearTimeout(idle);
    if(!worker)return;
    worker.onerror=worker.onmessageerror=null;
    // Termination also discards unresolved Comlink calls after a worker crash.
    api?.[releaseProxy]();
    worker.terminate();
    worker=api=null;
  }
  function finish(job,value){
    clearTimeout(job.timer);
    job.signal?.removeEventListener('abort',job.abort);
    job.resolve(value);
    if(job===active){
      active=null;
      if(queue.length)start(queue.shift());
      else if(worker)idle=setTimeout(stop,idleMs);
    }
  }
  function start(job){
    clearTimeout(idle);
    active=job;
    const fail=()=>{
      if(active!==job)return;
      retryAt=Date.now()+30000;
      stop();
      finish(job,null);
    };
    if(Date.now()<retryAt)return finish(job,null);
    try{
      if(!worker){
        worker=trackWorker(create());
        api=wrap(worker);
      }
      worker.onerror=worker.onmessageerror=fail;
      job.timer=setTimeout(fail,timeoutMs);
      job.call(api).then(value=>{
        if(active===job)finish(job,value);
      },fail);
    }catch{fail();}
  }
  function run(call,signal){
    if(signal?.aborted || (active && queue.length>=capacity))return Promise.resolve(null);
    return new Promise(resolve=>{
      const job={call,signal,resolve};
      job.abort=()=>{
        if(active===job)stop();
        else queue.splice(queue.indexOf(job),1);
        finish(job,null);
      };
      signal?.addEventListener('abort',job.abort,{once:true});
      if(active)queue.push(job);
      else start(job);
    });
  }
  function dispose(){
    while(queue.length)queue[0].abort();
    if(active)active.abort();
    stop();
  }
  return {run,dispose};
}

export const processing=createWorkerManager(
  ()=>new Worker(new URL('./capture.worker.js',import.meta.url),{type:'module'}),
  {capacity:globalThis.navigator?.hardwareConcurrency<=4?1:2}
);
globalThis.addEventListener?.('pagehide',processing.dispose);
if(import.meta.hot)import.meta.hot.dispose(processing.dispose);
