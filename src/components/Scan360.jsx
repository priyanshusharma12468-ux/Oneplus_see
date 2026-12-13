import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {cached} from '../performance/cache.js';
import {cloudOwner,latestModel,recordModel} from '../services/cloudModels.js';

import { apiFetch } from '../services/apiClient.js';
import { validateImageFile } from '../utils/imageOptimizer.js';

const Viewer=lazy(()=>import('./MeshViewer.jsx'));
const path='/api/seethrough/mesh';
const views=['Front','Front right','Right','Back right','Back','Back left','Left','Front left','Top'];
async function tile(file){
  const check=validateImageFile(file);
  if(!check.valid) throw new Error(check.error);
  const image=await createImageBitmap(file);
  const c=document.createElement('canvas');
  c.width=c.height=640;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#eee';
  ctx.fillRect(0,0,640,640);
  const scale=640/Math.max(image.width,image.height);
  const w=image.width*scale,h=image.height*scale;
  ctx.drawImage(image,(640-w)/2,(640-h)/2,w,h);
  image.close();
  return c.toDataURL('image/jpeg',.93);
}
async function sheet(photos){
  const c=document.createElement('canvas');
  c.width=c.height=1920;
  const ctx=c.getContext('2d');
  await Promise.all(photos.map(async (url,i)=>{
    const image=new Image();
    image.src=url;
    await image.decode();
    ctx.drawImage(image,i%3*640,Math.floor(i/3)*640);
  }));
  return new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.88));
}

export default function Scan360({file,onClose}){
  const [photos,change]=useState(()=>views.map(()=>null));
  const [index,select]=useState(0);
  const [available,enable]=useState(false);
  const [gpu,setGpu]=useState(false);
  const [busy,work]=useState(false);
  const [message,say]=useState('');
  const [model,show]=useState(null);
  const [blob,store]=useState(null);
  const [generated,toggle]=useState(false);
  const [job,watch]=useState(null);
  const [local,setLocal]=useState(false);
  const [sync,setSync]=useState(false);
  const owner=cloudOwner();
  const request=useRef();
  const count=photos.filter(Boolean).length;
  useEffect(()=>{
    let live=true;
    tile(file).then(url=>{if(live){change(list=>list.map((p,i)=>i?p:url));select(1);}})
      .catch(()=>{if(live)say('Retake the front view.');});
    const controller=new AbortController();
    cached(['recent-glb'],()=>null).then(value=>{if(live)setLocal(Boolean(value));});
    apiFetch(path,{signal:controller.signal}).then(r=>enable(r.available)).catch(()=>{});
    return ()=>{live=false;controller.abort();request.current?.abort();};
  },[file]);
  useEffect(()=>{
    if(!job)return;
    const controller=new AbortController();
    let timer,attempts=0;
    const resume=()=>{if(!document.hidden && !timer)timer=setTimeout(poll,50);};
    async function poll(){
      if(document.hidden){timer=null;return;}
      try{
        const data=await apiFetch(path+'/'+job,{signal:controller.signal});
        if(controller.signal.aborted)return;
        if(data instanceof Blob){
          store(data);watch(null);
          cached(['recent-glb'],()=>data,86400000,true).then(()=>cached(['recent-glb'],()=>null)).then(v=>setLocal(Boolean(v))).catch(()=>{});
          if(sync)recordModel(owner,job,'ready',data).catch(()=>say('Cloud save failed. Download the GLB to keep it.'));
          return;
        }
        if(++attempts>130) throw new Error();
        timer=setTimeout(poll,5000);
      }catch{
        if(!controller.signal.aborted){
          if(sync)recordModel(owner,job,'failed').catch(()=>{});
          watch(null);say('GPU model unavailable. Your multi-view model is ready.');}
      }
    }
    timer=setTimeout(poll,5000);
    document.addEventListener('visibilitychange',resume);
    return ()=>{document.removeEventListener('visibilitychange',resume);controller.abort();clearTimeout(timer);};
  },[job,sync,owner]);
  async function capture(e){
    const input=e.target.files[0];
    e.target.value='';
    if(!input)return;
    work(true);say('');
    try{
      const url=await tile(input);
      if(photos.some((p,i)=>i!==index && p===url))throw new Error('Duplicate photo. Choose a different angle.');
      const next=photos.map((p,i)=>index===i?url:p);
      change(next);
      if(next.includes(null))select(next.indexOf(null));
    }catch(error){say(error.message);}
    finally{work(false);}
  }
  async function build(){
    const controller=new AbortController();
    request.current=controller;
    work(true);say('');
    try{
      const body=new FormData();
      body.append('image',await sheet(photos),'views.jpg');
      if(gpu)body.append('partcrafter','yes');
      const data=await apiFetch(path,{method:'POST',body,signal:controller.signal});
      if(controller.signal.aborted)return;
      if(data.job && sync)await recordModel(owner,data.job,'processing').catch(()=>say('Cloud job sync unavailable.'));
      if(controller.signal.aborted)return;
      show(data.model);watch(data.job);
      if(gpu&&!data.job)say('GPU unavailable. Showing the multi-view estimate.');
    }catch(error){if(!controller.signal.aborted)say(error.message);}
    finally{work(false);}
  }
  async function reopen(offline=false){
    const controller=new AbortController();
    request.current=controller;
    work(true);say('');
    try{
      const result=offline?await cached(['recent-glb'],()=>null):await latestModel(owner,controller.signal);
      if(!result)throw new Error();
      store(result);toggle(true);
    }catch{say('No saved model available.');}
    finally{work(false);}
  }
  function back(){
    if(!model&&!blob)return onClose();
    watch(null);show(null);store(null);toggle(false);say('');
  }
  return <section className="mesh-flow">
    <div className="mesh-row"><button onClick={back}>← Back</button><small>SEETHROUGH / 360°</small></div>
    {message && <p role="status">{message}</p>}
    {model||blob ? <>
      <h2>{model?.name || 'Imported model'}</h2>
      {job && <p role="status">PartCrafter is generating a second model…</p>}
      {model && blob && <div className="mesh-row">
        <button aria-pressed={!generated} onClick={()=>toggle(false)}>Nine views</button>
        <button aria-pressed={generated} onClick={()=>toggle(true)}>PartCrafter</button>
      </div>}
      <p>{generated?'Imported or generated geometry · Verify against the real object.':'AI-estimated shape from nine views · Hidden parts are hypothetical.'} Drag to rotate. Pinch to zoom.</p>
      <Suspense fallback={<p>Loading viewer…</p>}><Viewer key={String(generated)} model={model} blob={generated?blob:null}/></Suspense>
    </> : <>
      <div className="mesh-row"><h2>{count===9?'Review angles':views[index]}</h2><strong>{count} / 9</strong></div>
      <progress aria-label="Angles photographed" max="9" value={count}/>
      <p>Use the first photo as the front. Move around the same object in 45° steps at a steady height. Keep the whole object in frame against a plain background. Finish directly overhead.</p>
      <div className="mesh-grid">{views.map((name,i)=><button key={name} disabled={busy} aria-pressed={index===i}
        onClick={()=>select(i)}>
        {photos[i]?<img alt="" src={photos[i]}/>:<strong>{i+1}</strong>}
        {photos[i]?'✓ ':''}{name}</button>)}</div>
      <div className="mesh-row">{[true,false].map(camera=><label className="st-upload" key={String(camera)}>
        {camera?(photos[index]?'Retake ':'Capture ')+views[index]:'Upload'}
        <input disabled={busy} type="file" accept="image/*" capture={camera?'environment':undefined} onChange={capture}/>
      </label>)}</div>
      <p>Tap a tile to replace it. Building sends the nine photos together for AI analysis.</p>
      {available && <label><input type="checkbox" checked={gpu} onChange={e=>setGpu(e.target.checked)}/> Also send the grid to PartCrafter for a front-view model</label>}
      {owner && gpu && <label><input type="checkbox" checked={sync} onChange={e=>setSync(e.target.checked)}/> Save generated model and job status to my online account</label>}
      <button aria-pressed="true" disabled={busy||count!==9} onClick={build}>{busy?'Processing…':'Build 3D model'}</button>
      {local && <button disabled={busy} onClick={()=>reopen(true)}>Reopen cached GPU model</button>}
      <details><summary>Open GLB or use Kaggle</summary>
        {owner && <button disabled={busy} onClick={()=>reopen()}>Open latest online model</button>}
        <p>Download the front view, run the private PartCrafter notebook, then open its GLB here.</p>
        {photos[0] && <a download="front.jpg" href={photos[0]}>Save front photo</a>}
        <a href="/partcrafter.ipynb" download>Download Kaggle notebook</a>
        <label className="st-upload">Open GLB<input type="file" disabled={busy} accept=".glb" onChange={e=>{
          const f=e.target.files[0];
          if(!f)return;
          if(f.size>16000000)return say('Choose a GLB under 16 MB.');
          say('');store(f);toggle(true);
        }}/></label>
      </details>
    </>}
  </section>;
}
