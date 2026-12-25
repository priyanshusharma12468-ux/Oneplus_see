import {transfer} from 'comlink';
import {processing} from './workerManager.js';

const supported=()=>typeof Worker==='function' && typeof createImageBitmap==='function' &&
  typeof OffscreenCanvas==='function' && typeof OffscreenCanvas.prototype.convertToBlob==='function';

const uploads=new WeakMap();
export function processUpload(file,mime,dimension,quality,signal){
  if(!supported() || signal?.aborted)return null;
  const existing=uploads.get(file);
  if(existing && existing.signal===signal && existing.dimension===dimension && existing.quality===quality)
    return existing.promise;
  const promise=processing.run(api=>api.upload(file,mime,dimension,quality),signal).finally(()=>{
    if(uploads.get(file)?.promise===promise)uploads.delete(file);
  });
  uploads.set(file,{promise,signal,dimension,quality});
  return promise;
}

export async function encodeFrame(canvas,mode,signal){
  if(!supported() || signal?.aborted)return null;
  let bitmap;
  try{
    bitmap=await createImageBitmap(canvas);
    return await processing.run(api=>api.encode(transfer(bitmap,[bitmap]),mode),signal);
  }catch{return null;}
  finally{bitmap?.close();}
}
export const encodeHDR=(canvas,signal)=>encodeFrame(canvas,'hdr',signal);
