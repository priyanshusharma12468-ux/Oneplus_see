let worker,id=0,idle;
const pending=new Map();
function stop(){
  clearTimeout(idle);
  worker?.terminate();
  worker=undefined;
  for(const job of pending.values()){clearTimeout(job.timeout);job.resolve(null);}
  pending.clear();
}
export function calculate(method,...args){
  return new Promise(resolve=>{
    clearTimeout(idle);
    if(!worker){
      try{worker=new Worker(new URL('./math.worker.js',import.meta.url),{type:'module'});}
      catch{return resolve(null);}
      worker.onmessage=({data})=>{
        const job=pending.get(data.id);
        if(!job)return;
        clearTimeout(job.timeout);
        pending.delete(data.id);
        job.resolve(data.result);
        if(!pending.size)idle=setTimeout(stop,15000);
      };
      worker.onerror=stop;
    }
    pending.set(++id,{resolve,timeout:setTimeout(stop,12000)});
    worker.postMessage({id,method,args});
  });
}
