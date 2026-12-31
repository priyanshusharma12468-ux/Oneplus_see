import {useState,useEffect} from 'react';
import {AnimatedOseeSparkle} from './AnimatedOseeSparkle.jsx';
import {deck} from '../performance/thinking.js';

export default function Thinking({activity,subject,stage,preview,phase,cancel}){
  const [next]=useState(deck);
  const [line,setLine]=useState(()=>next(subject,phase));
  useEffect(()=>{
    const tick=()=>{
      const text=next(subject,phase);
      if(text)setLine(text);
    };
    if(phase||preview)queueMicrotask(tick);
    const timer=setInterval(tick,2500);
    return ()=>clearInterval(timer);
  },[next,subject,phase,preview]);
  return <section className="scan-thinking">
    <AnimatedOseeSparkle state={activity} size={48}/>
    <div role="status">
      <strong>{preview?.title||'Luminous is thinking'}</strong>
      {typeof preview?.category==='string'&&<small>{preview.category}</small>}
      {typeof preview?.summary==='string'&&<p>{preview.summary}</p>}
      <small>{stage}</small>
    </div>
    <p className="thinking-line" key={line}>{line}</p>
    <button type="button" onClick={cancel}>Cancel</button>
  </section>;
}
