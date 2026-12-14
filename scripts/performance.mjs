import fs from 'node:fs';
import {execFile} from 'node:child_process';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
// Exercise the production worker with a synthetic image, no camera or translation API.
async function probeOcr(workerPath){
  const worker=new Worker(workerPath,{type:'module'});
  const report=result=>{document.body.dataset.perf=JSON.stringify(result); worker.terminate();};
  worker.onerror=e=>report({error:e.message});
  const canvas=document.createElement('canvas');
  canvas.width=640;canvas.height=320;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,640,320);
  ctx.fillStyle='black';ctx.font='bold 64px Arial';ctx.fillText('HELLO WORLD',72,178);
  const frame=await createImageBitmap(canvas);
  const second=await createImageBitmap(canvas);
  let coldMs;
  worker.onmessage=({data})=>{
    const result=data.value;
    const text=result?.regions?.map(r=>r.text).join(' ');
    if(text && coldMs===undefined){
      coldMs=result.ocrMs;
      worker.postMessage({id:'warm',type:'APPLY',path:['recognizeBitmap'],
        argumentList:[{type:'RAW',value:second},{type:'RAW',value:{maxDim:640}}]},[second]);
      return;
    }
    report(text?.replace(/\s/g,'').toUpperCase().includes('HELLOWORLD')
      ? {text,backend:result.backend,coldMs,warmMs:result.ocrMs}
      : {error:result?.value?.message || text || 'No readable text'});
  };
  worker.postMessage({id:'ocr',type:'APPLY',path:['recognizeBitmap'],
    argumentList:[{type:'RAW',value:frame},{type:'RAW',value:{maxDim:640}}]},[frame]);
}
function probe(profile,cycles){
  if(profile){
    const guest='0'.repeat(64);
    sessionStorage.setItem('luminous.guest',guest);
    sessionStorage.setItem('osee_user_preferences:guest:'+guest,JSON.stringify({performance:profile}));
  }
  const start=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const streams=[],frames=[],delays=[];
  let peak=0,paint=0,long=0,last,workers=0,maxWorkers=0;
  const live=()=>streams.filter(s=>s.active).length;
  navigator.mediaDevices.getUserMedia=async c=>{
    const stream=await start(c);streams.push(stream);peak=Math.max(peak,live());return stream;
  };
  window.Worker=class extends Worker{
    constructor(...a){super(...a);maxWorkers=Math.max(maxWorkers,++workers)}
    terminate(){workers--;super.terminate()}
  };
  new PerformanceObserver(l=>paint=l.getEntries().at(-1).startTime).observe({type:'largest-contentful-paint',buffered:true});
  new PerformanceObserver(l=>long+=l.getEntries().length).observe({type:'longtask',buffered:true});
  function tick(t){if(last)frames.push(t-last);last=t;requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
  const wait=t=>new Promise(r=>setTimeout(r,t));
  (async()=>{
    const buttons=()=>[...document.querySelectorAll('.osee-capture-mode')];
    for(let i=0;i<250&&!buttons().length;i++)await wait(20);
    const ready=Math.round(performance.now());
    const js=performance.getEntriesByType('resource').filter(r=>/\.m?js$/.test(r.name)).map(r=>new URL(r.name).pathname);
    await wait(1550);
    const heap=()=>Math.round(performance.memory.usedJSHeapSize/1048576);
    const mb=heap();
    let suspended,resumed;
    if(profile){
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));await wait(400);
      suspended=live();
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));await wait(900);
      resumed=live();
    }
    for(let i=1;i<=cycles;i++){
      const t=performance.now();
      buttons()[i%buttons().length].click();
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      delays.push(Math.round(performance.now()-t));await wait(170);
    }
    await wait(400);
    const avg=frames.reduce((a,b)=>a+b,0)/frames.length;
    document.body.dataset.perf=JSON.stringify({ready,profile,cycles,suspended,resumed,paint:Math.round(paint),fps:Math.round(1000/avg),p95:delays.sort((a,b)=>a-b)[Math.ceil(cycles*.95)-1],long,mb,endMB:heap(),streams:streams.length,peak,maxWorkers,workers,api:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).length,js});
  })().catch(e=>document.body.dataset.perf=JSON.stringify({error:e.message}));
}
const profileName=['auto','saver','high','balanced'].includes(process.env.PROFILE)?process.env.PROFILE:'';
const cycles=Math.min(300,Math.max(1,Number(process.env.CYCLES)||20));
const hold=12500+Math.max(0,cycles-20)*350;
const root=path.resolve('dist');
const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  if(name==='/hold')return setTimeout(()=>res.end('ok'),hold);
  const file=path.resolve(root,'.'+name);
  if(name==='/' && process.env.OCR){
    const worker=fs.readdirSync('dist/assets').find(n=>n.startsWith('ocr.worker-'));
    res.setHeader('Content-Type','text/html');
    return res.end('<body><script>('+probeOcr+')("/assets/'+worker+'")</script><img hidden src="/hold"></body>');
  }
  if(name==='/'){
    res.setHeader('Content-Type','text/html');
    return res.end(fs.readFileSync('dist/index.html','utf8').replace('<head>','<head><script>('+probe+')('+JSON.stringify(profileName)+','+cycles+')</script>').replace('</body>','<img hidden src="/hold"></body>'));
  }
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);return res.end()}
  const mime={js:'text/javascript',mjs:'text/javascript',css:'text/css',wasm:'application/wasm',json:'application/json'};
  res.setHeader('Content-Type',mime[name.split('.').pop()]||'application/octet-stream');
  const bytes=fs.readFileSync(file);
  if(process.env.SLOW){
    let offset=0;const timer=setInterval(()=>{res.write(bytes.subarray(offset,offset+=24000));if(offset>=bytes.length){clearInterval(timer);res.end()}},50);
  }else res.end(bytes);
}).listen(0,'127.0.0.1',()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'lumio-perf-'));
 execFile(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--no-first-run','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--window-size=390,844','--enable-precise-memory-info','--user-data-dir='+profile,'--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:hold+18000,maxBuffer:5000000},(err,out)=>{
  const raw=out.match(/data-perf="([^"]+)"/)?.[1];
  if(!raw)process.exitCode=1;
  if(!raw)console.log(err?.message||'No result');
  else{
   const data=JSON.parse(raw.replaceAll('&quot;','"'));
   let total=0,gz=0;
   for(const name of data.js||[]){const bytes=fs.readFileSync(root+name);total+=bytes.length;gz+=gzipSync(bytes).length}
   if(data.error)process.exitCode=1;
   console.log({...data,js:data.js?.length,total,gz});
  }
  server.close();
 });
});
