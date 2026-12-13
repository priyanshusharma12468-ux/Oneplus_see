import { useEffect, useRef, useState } from 'react';
import { BookOpen, Languages, Pause, Play, X } from 'lucide-react';
import { cameraFrame } from '../utils/cameraFrame.js';
import { encode } from '../utils/simulation.js';
import { codeFor,languages,translate } from '../utils/translation.js';
import '../styles/translation.css';

function LanguagePicker({target,offline,choose,close,notice}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    return ()=>element.close();
  },[]);
  const names=[...new Set([target,'English','Hindi',...Object.values(languages).sort()])];
  return <dialog ref={dialog} className="tr-picker" onCancel={close} aria-labelledby="tr-title"
    onTouchStart={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
    {notice}
    <div className="tr-line">
      <h2 id="tr-title">Translate into</h2>
      <button aria-label="Close language picker" onClick={close}><X/></button>
    </div>
    <p>{offline?'Choose a language for offline reading.':'Choose a language to start live translation. Camera frames are sent to Gemini as the view changes.'}</p>
    <div className="tr-language-list">
      {names.map(name=><button key={name} onClick={()=>choose(name)}>
        <span aria-hidden="true">{codeFor(name).toUpperCase()}</span>{name}
      </button>)}
    </div>
  </dialog>;
}

function sample(ctx,video,frame){
  const {sx,sy,sw,sh}=frame;
  ctx.drawImage(video,sx,sy,sw,sh,0,0,48,48);
  return ctx.getImageData(0,0,48,48).data;
}

function difference(a,b){
  if(!a || !b) return Infinity;
  let diff=0;
  for(let i=0;i<a.length;i+=4) diff+=Math.abs(a[i+1]-b[i+1]);
  return diff/(a.length/4);
}

function CameraCaption({videoRef,zoom,ratio,target}) {
  const [caption,setCaption]=useState('');
  const [status,setStatus]=useState('Point at text');
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const grid=document.createElement('canvas');
    grid.width=grid.height=48;
    const ctx=grid.getContext('2d',{willReadFrequently:true});
    const canvas=document.createElement('canvas');
    let timer,last,previous,nextRequest=0;
    async function read() {
      if(signal.aborted) return;
      const video=videoRef.current;
      let delay=220;
      try {
        if(document.hidden || !video?.videoWidth || !video.clientWidth || video.readyState<2) return;
        const frame=cameraFrame(video.videoWidth,video.videoHeight,ratio,
          video.clientHeight>video.clientWidth,zoom);
        const pixels=sample(ctx,video,frame);
        const movement=difference(pixels,previous);
        previous=pixels;
        if(difference(pixels,last)<5) return;
        // Let the camera settle before uploading. Only one request runs at a time.
        if(movement>15) {
          setCaption('');
          setStatus('Hold steady');
          last=null;
          return;
        }
        if(Date.now()<nextRequest) return;
        const {sx,sy,sw,sh}=frame;
        const scale=Math.min(1,960/Math.max(sw,sh));
        canvas.width=Math.round(sw*scale);
        canvas.height=Math.round(sh*scale);
        canvas.getContext('2d').drawImage(video,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
        setStatus('Translating…');
        setCaption('');
        const file=await encode(canvas,'image/jpeg',.84);
        if(signal.aborted || document.hidden) return;
        nextRequest=Date.now()+1500;
        const {translation}=await translate({task:'live',target:codeFor(target)},file,signal);
        if(signal.aborted || document.hidden || video.readyState<2) return;
        // A response from a previous view should never replace the new view.
        if(difference(pixels,sample(ctx,video,frame))>14) {
          last=null;
          setStatus('Hold steady');
          return;
        }
        last=pixels;
        setCaption(translation?.translated||'');
        setStatus(translation?'':'Point at readable text');
      } catch(err) {
        if(signal.aborted) return;
        last=null;
        if(err.status===429){
          setStatus('Live limit reached. Try again later.');
          delay=60000;
        } else {
          setStatus('Translation unavailable. Retrying…');
          delay=6000;
        }
      } finally {
        if(!signal.aborted) timer=setTimeout(read,delay);
      }
    }
    timer=setTimeout(read,100);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[videoRef,zoom,ratio,target]);
  return <div className="tr-caption" role="status" aria-live="polite">
    {caption?<p lang={codeFor(target)} dir="auto">{caption}</p>:<small>{status}</small>}
  </div>;
}

export default function LiveTranslation({offline,videoRef,zoom,ratio,active,target,setTarget,openReader,state,setState,notice}) {
  const live=state==='live' && !offline;
  if(state==='choose') return <LanguagePicker notice={notice} target={target} offline={offline}
    close={()=>setState('paused')} choose={name=>{setTarget(name);setState(offline?'paused':'live');}}/>;
  return <>
    <div className="tr-live" onTouchStart={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
      <button aria-label={'Change language, '+target} onClick={()=>setState('choose')}>
        <Languages/>{target}
      </button>
      {!offline && <button aria-label={live?'Pause translation':'Resume translation'} onClick={()=>setState(live?'paused':'live')}>
        {live?<Pause/>:<Play/>}
      </button>}
      <button aria-label="Open reader, offline translation and history" onClick={openReader}><BookOpen/></button>
    </div>
    {live && active && <CameraCaption key={target} videoRef={videoRef} zoom={zoom} ratio={ratio} target={target}/>}
    {offline && <div className="tr-caption"><small>Offline · Tap the shutter to read</small></div>}
  </>;
}
