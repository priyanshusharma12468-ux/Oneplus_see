const cancelled=()=>new DOMException('Cancelled','AbortError');
export function waitOnline(signal){
  if(signal.aborted)return Promise.reject(cancelled());
  if(navigator.onLine!==false)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const finish=()=>{
      window.removeEventListener('online',finish);
      signal.removeEventListener('abort',finish);
      if(signal.aborted)reject(cancelled());else resolve();
    };
    window.addEventListener('online',finish);
    signal.addEventListener('abort',finish);
  });
}
function delay(ms,signal){
  return new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(cancelled())};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},ms);
    signal.addEventListener('abort',cancel,{once:true});
  });
}
export async function recover(send,signal,update,stats){
  for(let i=0;;i++){
    if(signal.aborted)throw cancelled();
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,65000);
    try{return await send(controller.signal)}
    catch(e){
      if(signal.aborted)throw cancelled();
      if(controller.signal.aborted)throw Error('Scan timed out. Check your Library before trying again.',{cause:e});
      // Only repeat explicit pre-processing rejections. Never blindly replay a lost POST.
      if(i>=2||![429,503].includes(e.status)||!['GUEST_UNAVAILABLE','RATE_LIMITED','TOO_MANY_REQUESTS','RATE_LIMIT_EXCEEDED','AI_RATE_LIMIT_EXCEEDED','PUBLIC_AI_RATE_LIMIT_EXCEEDED'].includes(e.code)||e.retryAfter>8)throw e;
      stats.retries++;
      update?.({phase:'retry',message:'Waiting to retry…'});
      await delay(Math.max((e.retryAfter||0)*1000,600*2**i+Math.random()*300),signal);
      update?.({message:'Sending image…'});
    }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
  }
}
