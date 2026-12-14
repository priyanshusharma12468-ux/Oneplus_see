import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {cached} from '../performance/cache.js';
import {cloudOwner,latestModel,recordModel} from '../services/cloudModels.js';

import { apiFetch } from '../services/apiClient.js';
import { validateImageFile } from '../utils/imageOptimizer.js';
import { Camera, ImagePlus, RotateCcw, SwitchCamera } from 'lucide-react';
import { useCamera } from '../hooks/useCamera.js';
import { triggerFeedback } from '../utils/feedback.js';

const Viewer=lazy(()=>import('./MeshViewer.jsx'));
const path='/api/seethrough/mesh';
const workspace=import.meta.env.VITE_KAGGLE_NOTEBOOK_URL || '';
const notebookUrl=/^https:\/\/www\.kaggle\.com\/code\/[\w-]+\/[\w-]+(?:\/edit)?$/.test(workspace)
  ? workspace : 'https://www.kaggle.com/code';
const views=['Front','Front right','Right','Back right','Back','Back left','Left','Front left','Top'];
async function tile(file){
  const check=validateImageFile(file);
  if(!check.valid) throw new Error(check.error);
  const image=await createImageBitmap(file);
  try{return frameTile(image,image.width,image.height);}
  finally{image.close();}
}
function frameTile(image,width,height,cover=false){
  const c=document.createElement('canvas');
  c.width=c.height=640;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#eee';
  ctx.fillRect(0,0,640,640);
  const scale=640/(cover?Math.min(width,height):Math.max(width,height));
  const w=width*scale,h=height*scale;
  ctx.drawImage(image,(640-w)/2,(640-h)/2,w,h);
  return c.toDataURL('image/jpeg',.93);
}

function AngleCamera({photos,index,busy,save,upload,review,message}){
  const {videoRef,isActive,isStarting,error,startCamera,switchCamera}=useCamera();
  const [ready,setReady]=useState(false);
  const [flash,setFlash]=useState(false);
  const name=views[index];
  const label=(photos[index]?'Retake ':'Capture ')+name;
  useEffect(()=>{startCamera();},[startCamera]);
  useEffect(()=>{
    if(!flash)return;
    const timeout=setTimeout(()=>setFlash(false),240);
    return ()=>clearTimeout(timeout);
  },[flash]);
  function shoot(){
    const video=videoRef.current;
    if(busy || flash || !video?.videoWidth || video.readyState<2)return;
    save(()=>frameTile(video,video.videoWidth,video.videoHeight,true));
    setFlash(true);
    triggerFeedback('shutter');
  }
  return <div className="angle-camera">
    <div className="angle-preview">
      <video ref={videoRef} autoPlay muted playsInline onPlaying={()=>setReady(true)}
        onEmptied={()=>setReady(false)} aria-label="Live camera preview"/>
      {isActive && ready && <div className="angle-guide" aria-hidden="true"/>}
      {flash && <div className="angle-flash"/>}
      {!isActive && <div className="angle-status">
        {error || (isStarting?'Opening camera…':'Waiting for camera…')}
        {error && <button onClick={()=>startCamera()}><RotateCcw/> Retry</button>}
      </div>}
    </div>
    <p role="status">{message || (index===8?'Hold the camera directly above the object.':
      index===0?'Keep the whole object inside the frame.':'Move to the '+name.toLowerCase()+' view. Keep the object centered.')}</p>
    <div className="angle-controls">
      <label className="st-upload"><ImagePlus/>Upload<input aria-label="Upload angle" disabled={busy} type="file" accept="image/*" onChange={upload}/></label>
      {error && !isActive ?
        <label className="st-upload angle-shutter"><Camera/><input aria-label={label} type="file" accept="image/*" capture="environment" disabled={busy} onChange={upload}/></label> :
        <button type="button" className="angle-shutter" aria-label={label} data-feedback="custom"
          disabled={busy || flash || !isActive || !ready} onClick={shoot}><Camera/></button>}
      <button type="button" disabled={busy || isStarting || !isActive} onClick={switchCamera}><SwitchCamera/>Flip</button>
    </div>
    <button disabled={busy} onClick={review}>Review angles</button>
  </div>;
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
  const [review,setReview]=useState(!file);
  const [initializing,setInitializing]=useState(Boolean(file));
  const [available,enable]=useState(false);
  const [gpu,setGpu]=useState(false);
  const [busy,work]=useState(false);
  const [message,say]=useState('');
  const [model,show]=useState(null);
  const [blob,store]=useState(null);
  const [generated,toggle]=useState(false);
  const [job,watch]=useState(null);
  const [stage,setStage]=useState('');
  const stages={exterior:'COLMAP is matching camera angles and reconstructing the surface…',parts:'PartCrafter is generating possible components…',assembly:'Refining meshes and exporting GLB…'};
  const [local,setLocal]=useState(false);
  const [sync,setSync]=useState(false);
  const owner=cloudOwner();
  const request=useRef();
  const count=photos.filter(Boolean).length;
  useEffect(()=>{
    let live=true;
    if(file)tile(file).then(url=>{if(live){change(list=>list.map((p,i)=>i?p:url));select(1);}})
      .catch(()=>{if(live)say('Retake the front view.');})
      .finally(()=>{if(live)setInitializing(false);});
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
        setStage(data.stage);
        if(++attempts>225) throw new Error();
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
  function capture(e){
    const input=e.target.files[0];
    e.target.value='';
    if(!input)return;
    save(()=>tile(input));
  }
  async function save(read){
    work(true);say('');
    try{
      const url=await read();
      if(photos.some((p,i)=>i!==index && p===url))throw new Error('Duplicate photo. Choose a different angle.');
      const next=photos.map((p,i)=>index===i?url:p);
      change(next);
      if(next.includes(null))select(next.indexOf(null));
      else setReview(true);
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
      show(data.model);setStage('');watch(data.job);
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
  async function downloadViews(){
    work(true);
    try {
      const link=document.createElement('a');
      link.href=URL.createObjectURL(await sheet(photos));
      link.download='views.jpg';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    } catch {say('Could not prepare the nine photos. Try again.');}
    finally {work(false);}
  }
  async function saveOnline(file){
    work(true);
    try {
      const key=crypto.randomUUID().replaceAll('-','');
      await recordModel(owner,key,'ready',file);
      say('Saved to your online account.');
    } catch {say('Online save failed. Download the GLB to keep a copy.');}
    finally {work(false);}
  }
  function back(){
    if(!model&&!blob)return onClose();
    watch(null);show(null);store(null);toggle(false);say('');
  }
  return <section className="mesh-flow">
    <div className="mesh-row"><button disabled={busy} onClick={back}>← Back</button><small>SEETHROUGH / 360°</small></div>
      {message && (review || model || blob) && <p role="status">{message}</p>}
    {model||blob ? <>
      <h2>{model?.name || 'Imported model'}</h2>
      {!generated && model?.omittedParts>0 && <p role="status">Some parts could not be placed reliably and were left out.</p>}
      {job && <p role="status">{stages[stage] || 'Preparing 3D reconstruction…'}</p>}
      {model && blob && <div className="mesh-row">
        <button aria-pressed={!generated} onClick={()=>toggle(false)}>Nine views</button>
        <button aria-pressed={generated} onClick={()=>toggle(true)}>GPU model</button>
      </div>}
      <p>{generated?'Check the source labels. Component placement is approximate.':'AI-estimated shape from nine views · Hidden parts are hypothetical.'} Drag to rotate. Pinch to zoom.</p>
      <Suspense fallback={<p>Loading viewer…</p>}><Viewer key={String(generated)} model={model} blob={generated?blob:null}
        onlineSave={owner && !busy && !(generated && sync && model) ? saveOnline : null}/></Suspense>
    </> : <>
      <div className="mesh-row"><h2 aria-live="polite">{initializing?'Preparing photo…':review?(count?'Review angles':'Open 3D model'):(photos[index]?'Retake ':'')+views[index]}</h2>{(count>0 || !review) && <strong>{count} / 9</strong>}</div>
      {(count>0 || !review) && <progress aria-label="Angles photographed" max="9" value={count}/>}
      {!initializing && (!review ? <AngleCamera photos={photos} index={index} busy={busy} message={message}
        save={save} upload={capture} review={()=>{say('');setReview(true);}}/> : <>
      {count>0 && <><p>Tap an angle to capture or replace it. Keep the object still, center it and overlap adjacent views. Finish overhead.</p>
      <div className="mesh-grid">{views.map((name,i)=><button key={name} disabled={busy} aria-pressed={index===i}
        onClick={()=>{say('');select(i);setReview(false);}}>
        {photos[i]?<img alt="" src={photos[i]}/>:<strong>{i+1}</strong>}
        {photos[i]?'✓ ':''}{name}</button>)}</div>
      {count<9 ? <button aria-pressed="true" disabled={busy} onClick={()=>{say('');select(photos.indexOf(null));setReview(false);}}>Continue scan</button> : <>
      <p>Building sends the nine photos together for AI analysis.</p>
      {available && <label><input type="checkbox" checked={gpu} onChange={e=>setGpu(e.target.checked)}/> Reconstruct the exterior with COLMAP where available and estimate parts with PartCrafter on the GPU server</label>}
      {owner && gpu && <label><input type="checkbox" checked={sync} onChange={e=>setSync(e.target.checked)}/> Save generated model and job status to my online account</label>}
      <button aria-pressed="true" disabled={busy||count!==9} onClick={build}>{busy?'Processing…':'Build 3D model'}</button>
      </>}
      </>}
      {local && <button disabled={busy} onClick={()=>reopen(true)}>Reopen cached GPU model</button>}
      <details open={!count}><summary>Open GLB or use Kaggle</summary>
        {owner && <button disabled={busy} onClick={()=>reopen()}>Open latest online model</button>}
        <label className="st-upload">Open GLB<input type="file" disabled={busy} accept=".glb" onChange={e=>{
          const f=e.target.files[0];
          if(!f)return;
          if(f.size>16000000)return say('Choose a GLB under 16 MB.');
          say('');store(f);toggle(true);
        }}/></label>
        <div className="mesh-card">
          <h3>Kaggle GPU</h3>
          {count>0 ? <>
            <p>{count===9?'Save views.jpg for exterior reconstruction and estimated parts.':'Finish all nine angles for an exterior scan, or use front.jpg for estimated parts only.'}</p>
            {count===9 && <button disabled={busy} onClick={downloadViews}>Download all 9 views</button>}
            {photos[0] && <a download="front.jpg" href={photos[0]}>Save front photo</a>}
          </> : <p>To start a new scan, go back and capture the front view.</p>}
          <p>Attach one file to your private notebook. Enable GPU and Internet, run all cells, then download Luminous.glb and open it here. With no input, the robot demo uses GPU time and exports Demo.glb.</p>
          <div className="mesh-row">
            <a href={notebookUrl} target="_blank" rel="noreferrer">Open Kaggle ↗</a>
            <a href="/partcrafter.ipynb" download>Get notebook</a>
          </div>
        </div>
      </details>
      </>)}
    </>}
  </section>;
}
