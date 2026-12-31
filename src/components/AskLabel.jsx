import {memo, useEffect, useRef} from 'react';
import {useAnimationPerformance} from '../hooks/useAnimation.js';
import {play} from '../performance/animation.js';
import './askLabel.css';

export const AskLabel = memo(function AskLabel({paused=false, thinking=false}) {
  const label=useRef(null);
  const level=useAnimationPerformance();
  useEffect(()=>{
    if(paused || level==='reduced' || level==='performance')return;
    const duration=thinking?1800:5400;
    const animations=Array.from(label.current.querySelectorAll('.ask-glint'),(part,index)=>
      play(part,[
        {opacity:0},
        {opacity:1,offset:.16},
        {opacity:0,offset:.42},
        {opacity:0}
      ],{duration,delay:index*duration*.085,iterations:Infinity,easing:'ease-in-out'})
    );
    return ()=>animations.forEach(animation=>animation?.cancel());
  },[level,paused,thinking]);

  return <span ref={label} className="luminous-name ask-wordmark">
    <span>Ask<span className="ask-glint" aria-hidden="true">Ask</span></span>{' '}
    <span>Luminous<span className="ask-glint" aria-hidden="true">Luminous</span></span>
  </span>;
});
