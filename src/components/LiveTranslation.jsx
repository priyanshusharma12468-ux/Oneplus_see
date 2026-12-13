import { useEffect, useState } from 'react';
import { BookOpen, Languages, Pause } from 'lucide-react';
import { cameraFrame } from '../utils/cameraFrame.js';
import { encode } from '../utils/simulation.js';
import { codeFor,languages,translate } from '../utils/translation.js';
import '../styles/translation.css';

export default function LiveTranslation({offline,videoRef,zoom,ratio,active,target,setTarget,openReader}) {
  const [live,setLive]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    if(!active || !live) return;
    const controller=new AbortController();
    const {signal}=controller;
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    let timer,last,checked=0;
    async function read() {
      if(signal.aborted) return;
      const video=videoRef.current;
      let delay=1000;
      try {
        if(document.hidden || !video?.videoWidth || video.readyState<2) return;
        const {sx,sy,sw,sh}=cameraFrame(video.videoWidth,video.videoHeight,ratio,
          video.clientHeight>video.clientWidth,zoom);
        canvas.width=24; canvas.height=24;
        ctx.drawImage(video,sx,sy,sw,sh,0,0,24,24);
        const pixels=ctx.getImageData(0,0,24,24).data;
        let diff=0;
        if(last) for(let i=0;i<pixels.length;i+=4) diff+=Math.abs(pixels[i+1]-last[i+1]);
        if(last && diff/576<10 && Date.now()-checked<20000) return;
        last=pixels;
        checked=Date.now();
        setMessage('Reading…');
        const scale=Math.min(1,960/Math.max(sw,sh));
        canvas.width=Math.round(sw*scale); canvas.height=Math.round(sh*scale);
        ctx.drawImage(video,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
        const {translation:t}=await translate({task:'live',target:codeFor(target)},await encode(canvas),signal);
        if(!signal.aborted) setMessage(t ? (languages[t.language]||t.language)+' → '+t.translated : 'Move closer to the text');
        delay=3200;
      } catch(err) {
        if(!signal.aborted) { setMessage(err.message); setLive(false); }
        return;
      } finally {
        if(!signal.aborted) timer=setTimeout(read,delay);
      }
    }
    timer=setTimeout(read,300);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[active,live,videoRef,zoom,ratio,target]);
  return <div className="tr-live" onTouchStart={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
    <div className="tr-line">
      <select aria-label="Translate into" value={target} onChange={e=>{setTarget(e.target.value);setMessage('');}}>
        {Object.values(languages).map(l=><option key={l}>{l}</option>)}
      </select>
      <button disabled={!active||offline} aria-pressed={live} onClick={()=>{setLive(!live);setMessage('');}}>
        {live ? <Pause/> : <Languages/>}{live?'Pause':'Live'}
      </button>
      <button aria-label="Open reader, offline translation and history" onClick={openReader}><BookOpen/></button>
    </div>
    <p role="status" dir="auto">{offline?'Offline mode · Open the reader to change languages or go online.':message || (live?'Point at text':'Live sends occasional frames to Gemini. Tap the shutter for one scan.')}</p>
  </div>;
}
