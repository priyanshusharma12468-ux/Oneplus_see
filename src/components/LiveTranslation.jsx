import {quality} from '../performance/engine.js';
import { placeTranslations } from '../utils/translationLayout.js';
import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { BookOpen, Languages, Pause, Play, X, Check, Search } from 'lucide-react';
import { cameraFrame } from '../utils/cameraFrame.js';
import { encode } from '../utils/simulation.js';
import { codeFor,languages,translate } from '../utils/translation.js';
import '../styles/translation.css';

const nativeNames = Object.fromEntries(Object.entries(languages).map(([code,name]) => {
  const native = Intl.DisplayNames ? new Intl.DisplayNames([code], {type:'language'}).of(code) : name;
  return [name, native];
}));

function LanguagePicker({target,offline,choose,close,notice}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    return ()=>element.close();
  },[]);
  const [query,setQuery]=useState('');
  const term=query.trim().toLowerCase();
  const names=[...new Set([target,'English','Hindi',...Object.values(languages).sort()])]
    .filter(name=>[name,nativeNames[name],codeFor(name)].some(value=>value?.toLowerCase().includes(term)));
  return <dialog ref={dialog} className="tr-picker" onCancel={close} aria-labelledby="tr-title"
    onTouchStart={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
    {notice}
    <div className="tr-line">
      <h2 id="tr-title"><Languages aria-hidden="true"/>Translate into</h2>
      <button aria-label="Close language picker" onClick={close}><X/></button>
    </div>
    <p>{offline?'Choose a language for offline reading.':'Choose a language to go live. Gemini receives camera frames as the view changes.'}</p>
    <label className="tr-search">
      <Search aria-hidden="true"/>
      <input type="search" aria-label="Search languages" placeholder="Search languages"
        value={query} onChange={e=>setQuery(e.target.value)} />
    </label>
    <div className="tr-language-list" key={term}>
      {names.map(name=><button key={name} aria-pressed={target===name} onClick={()=>choose(name)}>
        <strong>{name}</strong>
        <span lang={codeFor(name)} dir="auto">{nativeNames[name]}</span>
        {target===name && <Check aria-hidden="true"/>}
      </button>)}
      {!names.length && <p role="status">No matching language. Try another name.</p>}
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

function TranslationLabels({regions,videoRef,target,fallback}) {
  const overlay=useRef(null);
  const [positions,setPositions]=useState(null);
  useLayoutEffect(()=>{
    const layer=overlay.current;
    const camera=videoRef.current?.parentElement;
    if(!camera) return;
    const controls=[...layer.parentElement.querySelectorAll('.tr-live,.osee-zoom-stack')];
    const labels=[...layer.querySelectorAll('.tr-label')];
    const layout=()=>{
      const area=layer.getBoundingClientRect();
      const avoid=controls.map(control=>{
        const rect=control.getBoundingClientRect();
        return {x:rect.left-area.left,y:rect.top-area.top,w:rect.width,h:rect.height};
      });
      const sizes=labels.map(node=>({w:node.offsetWidth,h:node.offsetHeight}));
      setPositions(placeTranslations(regions,camera.getBoundingClientRect(),area,sizes,avoid));
    };
    layout();
    const observer=new ResizeObserver(layout);
    [camera,layer,...labels,...controls].forEach(node=>observer.observe(node));
    return ()=>observer.disconnect();
  },[regions,videoRef]);
  return <>
    <div ref={overlay} className="tr-overlay" lang={codeFor(target)} role="status" aria-live="polite">
      <svg aria-hidden="true" width="100%" height="100%">
        {positions?.map((pos,i)=>pos && <g key={i}>
          <line x1={pos.startX} y1={pos.startY} x2={pos.endX} y2={pos.endY}/>
          <circle cx={pos.endX} cy={pos.endY} r="3"/>
        </g>)}
      </svg>
      {regions.map(({quote,translated},i)=>{
        const pos=positions?.[i];
        return <span key={i} dir="auto" className="tr-label" title={quote}
          style={pos?{left:pos.x,top:pos.y}:{visibility:'hidden'}}>{translated}</span>;
      })}
    </div>
    {positions && !positions.some(Boolean) && fallback}
  </>;
}

function CameraCaption({videoRef,zoom,ratio,target}) {
  const [caption,setCaption]=useState(null);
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
      const profile=quality();
      let delay=profile.fps===30?250:115;
      try {
        if(document.hidden || !video?.videoWidth || !video.clientWidth || video.readyState<2) return;
        const frame=cameraFrame(video.videoWidth,video.videoHeight,ratio,
          video.clientHeight>video.clientWidth,zoom);
        const pixels=sample(ctx,video,frame);
        const movement=difference(pixels,previous);
        previous=pixels;
        const change=difference(pixels,last);
        if(change<6) {
          delay=Math.min(450,profile.interval/3);
          return;
        }
        // Let the camera settle before uploading. Only one request runs at a time.
        if(movement>15) {
          setCaption(null);
          setStatus('Hold steady');
          last=null;
          return;
        }
        if(Date.now()<nextRequest) {
          delay=Math.min(180,nextRequest-Date.now());
          return;
        }
        const {sx,sy,sw,sh}=frame;
        const scale=Math.min(1,960/Math.max(sw,sh));
        const width=Math.round(sw*scale),height=Math.round(sh*scale);
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
        canvas.getContext('2d').drawImage(video,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
        setStatus('Translating…');
        if(change>14) setCaption(null);
        const file=await encode(canvas,'image/jpeg',.8);
        if(signal.aborted || document.hidden) return;
        nextRequest=Date.now()+profile.translation;
        const {translation}=await translate({task:'live',target:codeFor(target)},file,signal);
        if(signal.aborted || document.hidden || video.readyState<2) return;
        // A response from a previous view should never replace the new view.
        if(difference(pixels,sample(ctx,video,frame))>14) {
          last=null;
          setCaption(null);
          setStatus('Hold steady');
          return;
        }
        last=pixels;
        setCaption(translation);
        setStatus(translation?'':'Point at readable text');
      } catch(err) {
        if(signal.aborted || document.hidden || err.name==='AbortError') return;
        last=null;
        if(err.status===429){
          setCaption(null);
          setStatus('Live limit reached. Try again later.');
          delay=60000;
        } else {
          setCaption(null);
          setStatus('Translation unavailable. Retrying…');
          delay=6000;
        }
      } finally {
        if(!signal.aborted) timer=setTimeout(read,delay);
      }
    }
    timer=setTimeout(read,0);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[videoRef,zoom,ratio,target]);
  const fallback=<div className="tr-caption" role="status" aria-live="polite">
    {caption?<p lang={codeFor(target)} dir="auto">{caption.translated}</p>:<small>{status}</small>}
  </div>;
  return caption?.regions?.length
    ? <TranslationLabels regions={caption.regions} videoRef={videoRef} target={target} fallback={fallback}/>
    : fallback;
}

export default function LiveTranslation({offline,videoRef,zoom,ratio,active,target,setTarget,openReader,state,setState,notice}) {
  const toolbar=useRef(null);
  useLayoutEffect(()=>{
    const bar=toolbar.current;
    const stack=bar?.parentElement.querySelector('.osee-zoom-stack');
    if(!stack) return;
    const align=()=>{
      const stage=bar.parentElement;
      const center=stack.offsetLeft+stack.offsetWidth/2;
      bar.style.right=(stage.clientWidth-center-28)+'px';
      bar.style.bottom=(stage.clientHeight-stack.offsetTop+6)+'px';
    };
    align();
    const observer=new ResizeObserver(align);
    observer.observe(stack);
    observer.observe(bar.parentElement);
    return ()=>observer.disconnect();
  },[state,active]);
  const live=state==='live' && !offline;
  const [offlineOpen,setOfflineOpen]=useState(false);
  const expanded=offline ? offlineOpen : !live;
  if(state==='choose') return <LanguagePicker notice={notice} target={target} offline={offline}
    close={()=>setState('paused')} choose={name=>{setTarget(name);setState(offline?'paused':'live');}}/>;
  return <>
    <div ref={toolbar} className="tr-live" data-open={expanded} onTouchStart={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
      <div className="tr-tools" aria-hidden={!expanded}>
        <button disabled={!expanded} aria-label={'Change language, '+target} onClick={()=>{setOfflineOpen(false);setState('choose');}}>
          <Languages/>{target}
        </button>
        <button disabled={!expanded} aria-label="Open reader, offline translation and history" onClick={openReader}><BookOpen/></button>
      </div>
      <button className={live?'tr-orb live-pause':'tr-orb'} aria-expanded={expanded}
        aria-label={offline?'Translation options':live?'Pause translation':'Resume translation'}
        onClick={()=>offline?setOfflineOpen(!offlineOpen):setState(live?'paused':'live')}>
        {offline?(expanded?<X/>:<Languages/>):live?<Pause/>:<Play/>}
      </button>
    </div>
    {live && active && <CameraCaption key={[target,ratio,zoom].join("-")} videoRef={videoRef} zoom={zoom} ratio={ratio} target={target}/>}
    {offline && <div className="tr-caption"><small>Offline · Tap the shutter to read</small></div>}
  </>;
}
