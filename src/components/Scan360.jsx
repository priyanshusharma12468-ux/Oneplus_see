import {takeEditor} from '../services/guestAccess.js';
import {encodeFrame} from '../performance/capture.js';
import { LuminousMark } from './LuminousMark.jsx';
import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react';
import {currentOwner} from '../utils/identity.js';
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
const gpuReasons={
  GPU_AUTH:'Kaggle denied access. Check the server token.',
  GPU_QUOTA:'Kaggle GPU hours are used up.',
  GPU_REJECTED:'Kaggle declined this scan.',
  GPU_STORAGE:'Could not transfer the photos.',
  GPU_CAPACITY:'Waiting for a free Kaggle GPU.',
  GPU_CONNECTION:'Reconnecting to Kaggle.',
};
const views=['Front','Front right','Right','Back right','Back','Back left','Left','Front left','Top'];
async function tile(file,signal){
  const check=validateImageFile(file);
  if(!check.valid) throw new Error(check.error);
  const image=await createImageBitmap(file);
  try{return frameTile(image,image.width,image.height,false,signal);}
  finally{image.close();}
}
async function frameTile(image,width,height,cover,signal){
  const c=document.createElement('canvas');
  c.width=c.height=640;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#eee';
  ctx.fillRect(0,0,640,640);
  const scale=640/(cover?Math.min(width,height):Math.max(width,height));
  const w=width*scale,h=height*scale;
  ctx.drawImage(image,(640-w)/2,(640-h)/2,w,h);
  const encoded=await encodeFrame(c,'tile',signal);
  if(signal.aborted)return null;
  return encoded || c.toDataURL('image/jpeg',.93);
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
    save(signal=>frameTile(video,video.videoWidth,video.videoHeight,true,signal));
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
  const [kaggle,setKaggle]=useState(false);
  const resumeKey='luminous:gpu:'+currentOwner();
  const [pending]=useState(()=>{
    if(file)return null;
    try{
      const saved=JSON.parse(sessionStorage.getItem(resumeKey));
      if(saved && Date.now()-saved.time<86400000 && /^[a-f0-9]{32}$/.test(saved.id))return saved;
    }catch{/* Storage may be disabled. */}
    return null;
  });
  const [provider,setProvider]=useState(pending?'kaggle':'');
  const [busy,work]=useState(false);
  const [message,say]=useState('');
  const [model,show]=useState(null);
  const [blob,store]=useState(null);
  const [generated,toggle]=useState(false);
  const [job,watch]=useState(pending?.id||null);
  const [stage,setStage]=useState(pending?'checking':'');
  const stages={checking:'Checking your scan…',queued:'Kaggle accepted the scan. Waiting for a free GPU. You can leave and reopen it in this tab.',output:'Kaggle finished. Retrieving the model…',running:'Kaggle is reconstructing your model. This can take several minutes.',retry:'Reconnecting to the GPU…',exterior:'COLMAP is matching camera angles and reconstructing the surface…',parts:'PartCrafter is generating possible components…',assembly:'Refining meshes and exporting GLB…'};
  const [waiting,setWaiting]=useState(false);
  const [local,setLocal]=useState(false);
  const [sync,setSync]=useState(Boolean(pending?.sync));
  const owner=cloudOwner();
  const request=useRef();
  const count=photos.filter(Boolean).length;
  useEffect(()=>{
    let live=true;
    const controller=new AbortController();
    if(file)tile(file,controller.signal).then(url=>{if(live){change(list=>list.map((p,i)=>i?p:url));select(1);}})
      .catch(()=>{if(live)say('Retake the front view.');})
      .finally(()=>{if(live)setInitializing(false);});
    cached(['recent-glb'],()=>null).then(value=>{if(live)setLocal(Boolean(value));});
    apiFetch(path,{signal:controller.signal}).then(r=>{if(live){enable(r.available);setKaggle(r.kaggle);}}).catch(()=>{});

    return ()=>{live=false;controller.abort();request.current?.abort();};
  },[file,resumeKey]);
  useEffect(()=>{
    if(!job)return;
    const controller=new AbortController();
    let timer,attempts=0,errors=0,inFlight=false;
    const delay=provider==='kaggle'?20000:7000;
    function forget(){
      try{if(JSON.parse(sessionStorage.getItem(resumeKey))?.id===job)sessionStorage.removeItem(resumeKey);}catch{/* optional */}
    }
    const resume=()=>{
      clearTimeout(timer);
      if(!document.hidden && !inFlight)timer=setTimeout(poll,50);
    };
    async function poll(){
      if(document.hidden || inFlight || controller.signal.aborted)return;
      inFlight=true;
      try{
        const data=await apiFetch(path+'/'+job+(provider==='kaggle'?'?provider=kaggle':''),{signal:controller.signal});
        if(controller.signal.aborted)return;
        if(data instanceof Blob){
          forget();store(data);toggle(true);watch(null);say('');triggerFeedback('success');
          cached(['recent-glb'],()=>data,86400000,true).then(()=>cached(['recent-glb'],()=>null)).then(v=>setLocal(Boolean(v))).catch(()=>{});
          if(sync)recordModel(owner,job,'ready',data).catch(()=>say('Cloud save failed. Download the GLB to keep it.'));
          return;
        }
        errors=0;
        setStage(data.stage);
        if(provider!=='kaggle' && ++attempts>195)throw new Error();
        timer=setTimeout(poll,data.stage==='queued'?30000:delay);
      }catch(error){
        if(!controller.signal.aborted){
          if(error.status===0 || error.status===429 || error.status>=500){
            if(++errors<=8){
              setStage(error.code==='GPU_OUTPUT'?'output':'retry');
              timer=setTimeout(poll,Math.min(60000,delay*errors));return;
            }
            if(provider==='kaggle'){
              watch(null);setReview(true);
              say('Could not check this scan. Reopen 3D model in this tab to resume without uploading again.');
              return;
            }
          }
          if(sync)recordModel(owner,job,'failed').catch(()=>{});
          forget();watch(null);setReview(true);
          say(error.code?.startsWith('GPU_')?error.message:'GPU reconstruction stopped. Retry the scan.');
        }
      }finally{inFlight=false;}
    }
    timer=setTimeout(poll,5000);
    document.addEventListener('visibilitychange',resume);
    return ()=>{document.removeEventListener('visibilitychange',resume);controller.abort();clearTimeout(timer);};
  },[job,sync,owner,provider,resumeKey]);
  function capture(e){
    const input=e.target.files[0];
    e.target.value='';
    if(!input)return;
    save(signal=>tile(input,signal));
  }
  async function save(read){
    work(true);say('');
    try{
      const controller=new AbortController();
      request.current?.abort();
      request.current=controller;
      const url=await read(controller.signal);
      if(controller.signal.aborted)return;
      if(photos.some((p,i)=>i!==index && p===url))throw new Error('Duplicate photo. Choose a different angle.');
      const next=photos.map((p,i)=>index===i?url:p);
      change(next);
      if(next.includes(null))select(next.indexOf(null));
      else {setReview(true);await build(next);}
    }catch(error){say(error.message);}
    finally{work(false);}
  }
  const resumeBuild=useEffectEvent(()=>{
    const body=takeEditor(path);
    if(body)build([],body);
  });
  useEffect(()=>{
    const timer=setTimeout(()=>resumeBuild(),0);
    return ()=>clearTimeout(timer);
  },[]);
  async function build(angles=photos,resumed=null){
    const controller=new AbortController();
    request.current=controller;
    function remember(id){
      if(sync)recordModel(owner,id,'processing').catch(()=>say('Cloud job sync unavailable.'));
      try{sessionStorage.setItem(resumeKey,JSON.stringify({id,time:Date.now(),sync}));}catch{/* optional */}
    }
    work(true);say('');
    try{
      const body=new FormData();
      body.append('image',resumed?.get('image')||await sheet(angles),'views.jpg');
      body.append('partcrafter','auto');
      const send=()=>apiFetch(path,{method:'POST',body,signal:controller.signal});
      let data=await send();
      if(controller.signal.aborted)return;
      if(data.provider==='kaggle'){
        work(false);
        const estimate=new FormData();
        estimate.append('image',body.get('image'),'views.jpg');
        if(data.model)show(data.model);
        else apiFetch(path,{method:'POST',body:estimate,signal:controller.signal})
          .then(r=>{if(!controller.signal.aborted)show(r.model);}).catch(()=>{});
        if(data.retryMs)setWaiting(true);
        try{
          let retries=0;
          while(data.retryMs && !controller.signal.aborted){
            if(retries++>=3){
              say((gpuReasons[data.gpuIssue]||'No GPU slot is available.')+' Automatic retries stopped. You can retry later.');
              setReview(true);
              return;
            }
            const delay=Math.max(1000,data.retryMs);
            const seconds=Math.ceil(delay/1000);
            const wait=seconds>=60?Math.ceil(seconds/60)+' min':seconds+' sec';
            say((gpuReasons[data.gpuIssue]||'Waiting for the next GPU slot.')+' Retrying in '+wait+'. Keep this screen open.');
            await new Promise(resolve=>{
              const done=()=>{clearTimeout(timer);controller.signal.removeEventListener('abort',done);resolve();};
              const timer=setTimeout(done,delay);
              controller.signal.addEventListener('abort',done,{once:true});
            });
            if(controller.signal.aborted)return;
            data=await send();
          }
        }finally{if(!controller.signal.aborted)setWaiting(false);}
        if(controller.signal.aborted)return;
        say('');
      }
      setProvider(data.provider||'');setStage(data.provider?'checking':'');watch(data.job);
      if(data.provider==='kaggle'){
        remember(data.job);
      }else{
        if(data.job && sync)recordModel(owner,data.job,'processing').catch(()=>say('Cloud job sync unavailable.'));
        show(data.model);
        if(!data.job)say((gpuReasons[data.gpuIssue] || (data.available?'The GPU worker did not accept this scan.':'GPU is not configured.'))+' Showing the nine-view estimate.');
      }
    }catch(error){if(!controller.signal.aborted)say(error.message);}
    finally{if(!controller.signal.aborted)work(false);}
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
    request.current?.abort();
    request.current=null;
    if((!model&&!blob) || job)return onClose();
    setWaiting(false);setProvider('');watch(null);show(null);store(null);toggle(false);say('');
  }
  return <section className="mesh-flow">
    <div className="mesh-row"><button disabled={busy} onClick={back}>← Back</button><small>SEETHROUGH / 360°</small></div>
    {waiting&&<button type="button" onClick={()=>{
      request.current?.abort();
      setWaiting(false);setReview(true);work(false);
      say('Automatic retries stopped. Any job already submitted may still run.');
    }}>Stop automatic retries</button>}
      {message && (review || model || blob) && <p role="status">{message}</p>}
    {waiting&&!model ? <div className="mesh-card"><h2>Waiting for a free GPU</h2><progress aria-label="Waiting for GPU"/></div> : job&&!model&&!blob ? <div className="mesh-card" role="status">
      <small>{provider==='kaggle'?'KAGGLE GPU':'GPU'}</small>
      <LuminousMark size={58} state="generating"/><h2>Building your 3D model</h2><progress aria-label="Reconstructing"/>
      <p>{stages[stage] || 'Preparing reconstruction…'}</p>
      {provider==='kaggle' && <p>The model opens automatically. To resume in this tab, return to Open 3D model.</p>}
    </div> : model||blob ? <>
      <h2>{model?.name || (provider==='kaggle'?'GPU reconstruction':'Imported model')}</h2>
      {!generated && model?.omittedParts>0 && <p role="status">Some parts could not be placed reliably and were left out.</p>}
      {job && <p role="status">{stages[stage] || 'Preparing 3D reconstruction…'}</p>}
      {model && !blob && !job && !waiting && count===9 && (kaggle || available) &&
        <button disabled={busy} onClick={()=>build()}>Retry GPU with these photos</button>}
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
      {!review && <small>Photo 9 starts AI processing automatically. GPU scans use a private Kaggle dataset for all nine views.</small>}
      {owner && available && count<9 && <label><input type="checkbox" checked={sync} onChange={e=>setSync(e.target.checked)}/> Save the GPU model online</label>}
      {busy && count===9 ? <div className="mesh-card" role="status"><h2>{kaggle?'Preparing private scan and submitting to Kaggle…':'Processing nine views…'}</h2><progress aria-label="Sending photos"/></div> : !initializing && (!review ? <AngleCamera photos={photos} index={index} busy={busy} message={message}
        save={save} upload={capture} review={()=>{say('');setReview(true);}}/> : <>
      {count>0 && <><p>Tap an angle to capture or replace it. Keep the object still, center it and overlap adjacent views. Finish overhead.</p>
      <div className="mesh-grid">{views.map((name,i)=><button key={name} disabled={busy} aria-pressed={index===i}
        onClick={()=>{say('');select(i);setReview(false);}}>
        {photos[i]?<img alt="" src={photos[i]}/>:<strong>{i+1}</strong>}
        {photos[i]?'✓ ':''}{name}</button>)}</div>
      {count<9 ? <button aria-pressed="true" disabled={busy} onClick={()=>{say('');select(photos.indexOf(null));setReview(false);}}>Continue scan</button> : <>
      <p>Retry sends all nine views for AI processing{kaggle?' and private Kaggle reconstruction':''}.</p>
      <button aria-pressed="true" disabled={busy} onClick={()=>build()}>Retry reconstruction</button>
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
