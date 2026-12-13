import {toneMap} from '../utils/cameraFrame.js';

self.onmessage=async ({data:bitmap})=>{
  try{
    const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    toneMap(image.data);
    ctx.putImageData(image,0,0);
    self.postMessage(await canvas.convertToBlob({type:'image/jpeg',quality:.92}));
  }catch{bitmap.close();self.postMessage(null);}
};
