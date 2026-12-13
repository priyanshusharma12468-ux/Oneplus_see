import {trackWorker} from './engine.js';

export async function encodeHDR(canvas){
  if(!globalThis.OffscreenCanvas || !globalThis.createImageBitmap || !globalThis.Worker)return null;
  let worker,bitmap,timer;
  try{
    bitmap=await createImageBitmap(canvas);
    worker=trackWorker(new Worker(new URL('./capture.worker.js',import.meta.url),{type:'module'}));
    return await new Promise(resolve=>{
      timer=setTimeout(()=>resolve(null),5000);
      worker.onerror=()=>resolve(null);
      worker.onmessage=e=>resolve(e.data);
      worker.postMessage(bitmap,[bitmap]);
    });
  }catch{return null;}
  finally{clearTimeout(timer);bitmap?.close();worker?.terminate();}
}
