import {metrics} from './engine.js';

// Serialize permission prompts. A stale request must release its tracks before the next open.
const releases=new WeakMap();
export function releaseStream(stream){releases.get(stream)?.();}
let pending=Promise.resolve();
export function openCamera(constraints,current){
  const open=pending.then(async()=>{
    if(!current())throw new DOMException('Cancelled','AbortError');
    const stream=await navigator.mediaDevices.getUserMedia(constraints);
    if(!current()){
      stream.getTracks().forEach(t=>t.stop());
      throw new DOMException('Cancelled','AbortError');
    }
    metrics.streams++;
    let closed=false;
    const release=()=>{
      if(closed)return;
      closed=true;
      metrics.streams--;
    };
    releases.set(stream,release);
    stream.addEventListener('inactive',release,{once:true});
    return stream;
  });
  pending=open.catch(()=>{});
  return open;
}
export function resolution({width,height,fps}){
  return {width:{ideal:width},height:{ideal:height},frameRate:{ideal:Math.min(fps,60)}};
}
