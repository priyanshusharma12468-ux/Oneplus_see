import {sample,same,arithmetic} from './math.js';
self.onmessage=({data:{id,method,args}})=>{
  try {self.postMessage({id,result:method==='sample'?sample(...args):method==='arithmetic'?arithmetic(...args):same(...args)});}
  catch {self.postMessage({id,result:null});}
};
