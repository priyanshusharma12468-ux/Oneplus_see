import {expose} from 'comlink';
import {toneMap} from '../utils/cameraFrame.js';
import {resizeImage} from './resize.js';

expose({
  async upload(file,mime,dimension,quality){
    const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
    try{return await resizeImage(bitmap,file,mime,dimension,quality,true);}
    finally{bitmap.close();}
  },
  async encode(bitmap,mode){
    const hdr=mode==='hdr';
    const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
    const ctx=canvas.getContext('2d',{willReadFrequently:hdr});
    try{ctx.drawImage(bitmap,0,0);}
    finally{bitmap.close();}
    if(hdr){
      const image=ctx.getImageData(0,0,canvas.width,canvas.height);
      toneMap(image.data);
      ctx.putImageData(image,0,0);
    }
    const blob=await canvas.convertToBlob({type:'image/jpeg',quality:hdr ? .92 : .93});
    if(hdr)return blob;
    if(typeof globalThis.FileReaderSync==='function')return new globalThis.FileReaderSync().readAsDataURL(blob);
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
});
