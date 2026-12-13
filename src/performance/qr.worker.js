import {tryJsQrOnRegion} from './qrPass.js';
self.onmessage=({data:{bitmap,passes}})=>{
  try{
    for(const args of passes){
      const result=tryJsQrOnRegion(bitmap,...args);
      if(result){self.postMessage(result);return;}
    }
    self.postMessage(null);
  }finally{bitmap.close();}
};
