import { AskLabel } from './AskLabel.jsx';
import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useAnimationPerformance } from '../hooks/useAnimation.js';
import { play } from '../performance/animation.js';
import { states } from '../logo/AIStateController.js';
import { renderTier } from '../logo/PerformanceManager.js';
import { SVGLogoFallback } from '../logo/SVGLogoFallback.jsx';
import { listenForAmplitude } from '../logo/audio.js';

let inUse=false;
export const LuminousMark = memo(function LuminousMark({size=28,state='idle',lightweight=false}) {
  const level=useAnimationPerformance();
  const root=useRef(null);
  const control=useRef({state,amplitude:0,tap:0});
  const [visible,setVisible]=useState(false);
  const [failed,setFailed]=useState(false);
  const [rest,setRest]=useState(false);
  const transient=state==='completed'||state==='error';
  const current=transient && rest ? 'idle' : state;
  const defer = level==='balanced' && ['idle','completed','error','scanning'].includes(current);
  const tier=renderTier(level,lightweight || failed || defer);
  useLayoutEffect(()=>{
    control.current.state=current;
  },[current]);
  useEffect(()=>{
    if (!transient) return;
    const timer=setTimeout(()=>setRest(true),1400);
    return ()=>{ clearTimeout(timer); setRest(false); };
  },[transient,state]);
  useEffect(()=>{
    const node=root.current;
    let intersects=!globalThis.IntersectionObserver;
    const update=()=>setVisible(intersects && !document.hidden);
    const observer=globalThis.IntersectionObserver && new IntersectionObserver(([entry])=>{
      intersects=entry.isIntersecting;
      update();
    });
    observer?.observe(node);
    document.addEventListener('visibilitychange',update);
    let response;
    const touch=()=>{
      control.current.tap=performance.now();
      response?.cancel();
      response=play(node,[{transform:'none'},{transform:'scale(.84) rotate(-10deg)',offset:.24},{transform:'scale(1.12) rotate(7deg)',offset:.6},{transform:'none'}],{duration:380});
    };
    node.addEventListener('pointerdown',touch);
    update();
    return ()=>{
      response?.cancel();
      observer?.disconnect();
      document.removeEventListener('visibilitychange',update);
      node.removeEventListener('pointerdown',touch);
    };
  },[]);
  useEffect(()=>{
    if (!visible || tier==='svg' || inUse || !globalThis.WebGL2RenderingContext) return;
    const node=root.current;
    let disposed=false, stop, canvas;
    const fallback=()=>{ if(!disposed) setFailed(true); };
    async function start(){
      const {startStage}=await import('../logo/stage.js');
      if (disposed || inUse) return;
      inUse=true;
      canvas=document.createElement('canvas');
      node.append(canvas);
      stop=startStage(canvas,size,tier,control,()=>{
        node.classList.add('has-glass');
        node.querySelector('svg')?.pauseAnimations?.();
      },fallback);
    }
    // Keep the first paint, camera acquisition and navigation free of shader work.
    const timer=setTimeout(()=>start().catch(fallback),180);
    return ()=>{
      disposed=true;
      clearTimeout(timer);
      if (canvas) {
        inUse=false;
        node.classList.remove('has-glass');
        node.querySelector('svg')?.unpauseAnimations?.();
        stop?.();
        canvas.remove();
      }
    };
  },[visible,tier,size]);
  useEffect(()=>{
    if (visible && current==='listening' && tier!=='svg') return listenForAmplitude(control);
  },[visible,current,tier]);
  return <span ref={root} className="luminous-mark" data-state={current} aria-hidden="true" style={{width:size,height:size}}>
    <SVGLogoFallback state={current} animate={visible && level!=='reduced' && level!=='performance'}/>
  </span>;
});

export function AskLuminous({state='idle', lightweight=false}) {
  return <><LuminousMark state={state} lightweight={lightweight}/><AskLabel thinking={state==='thinking'}/></>;
}

export function StatusMark({state,lightweight=false,detail}) {
  const id=useId();
  const native='showPopover' in HTMLElement.prototype;
  const [expanded,toggle]=useState(false);
  return <>
    <button type="button" className="luminous-status" popoverTarget={native?id:undefined}
      onClick={native?undefined:()=>toggle(open=>!open)} aria-expanded={native?undefined:expanded} aria-label={'AI status · '+states[state][0]}>
      <LuminousMark state={state} lightweight={lightweight}/>
    </button>
    {(native || expanded) && <div id={id} className="luminous-panel" popover={native?"auto":undefined} role="status">
      <small>Luminous</small>
      <strong>{states[state][0]}</strong>
      {detail && <span>{detail}</span>}
    </div>}
  </>;
}
