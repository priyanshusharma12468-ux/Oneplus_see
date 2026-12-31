import {registerPlugin} from '@capacitor/core';

const native=registerPlugin('LuminousApi');
const host='https://osee-ai-jade.vercel.app';

// Let Request encode multipart boundaries and filenames exactly as on the website.
async function encode(request){
  if(!request.body)return undefined;
  const blob=await request.blob();
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function androidFetch(url,options,api=native){
  const request=new Request(url,options);
  const endpoint=new URL(request.url);
  if(endpoint.origin!==host||!endpoint.pathname.startsWith('/api/'))throw Error('Invalid API destination');
  const {signal,method}=request;
  signal.throwIfAborted();
  const body=await encode(request);
  signal.throwIfAborted();
  const id=crypto.randomUUID();
  const path=endpoint.pathname+endpoint.search;
  const headers=Object.fromEntries(request.headers);
  return new Promise((resolve,reject)=>{
    let stream,finished=false;
    function finish(error){
      if(finished)return;
      finished=true;
      signal.removeEventListener('abort',abort);
      if(error){
        stream?.error(error);
        reject(error);
      }else stream?.close();
    }
    function abort(){
      if(finished)return;
      finish(new DOMException('Cancelled','AbortError'));
      api.cancel({id}).catch(()=>{});
    }
    signal.addEventListener('abort',abort,{once:true});
    api.stream({path,method,id,headers,body},(event,error)=>{
      if(finished)return;
      if(error)return finish(error);
      if(event.done)return finish();
      if(event.status){
        const payload=[204,205,304].includes(event.status)?null:new ReadableStream({
          start(controller){stream=controller},cancel:abort
        });
        resolve(new Response(payload,{status:event.status,headers:event.headers}));
      }else if(event.data&&stream){
        const raw=atob(event.data),bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        stream.enqueue(bytes);
      }
    }).catch(finish);
  });
}
