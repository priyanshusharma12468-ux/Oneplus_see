import {useState,useEffect,useRef} from 'react';
import {readMind,updateMind} from '../services/intelligence.js';
import {currentOwner} from '../utils/identity.js';
import {MarkdownText} from '../components/MarkdownText.jsx';
import {load} from './resources.js';
import {calculate} from './calculate.js';

export default function Practice({item,topic,onAsk,owner}){
  const [attempt,setAttempt]=useState('');
  const [steps,reveal]=useState(0);
  const [grade,setGrade]=useState(null);
  const [busy,setBusy]=useState(false);
  const request=useRef();
  useEffect(()=>()=>request.current?.abort(),[]);
  async function check(){
    if(!attempt.trim()||busy)return;
    const controller=new AbortController();
    request.current=controller;
    const {signal}=controller;
    setBusy(true);
    try {
      const numeric=await calculate('same',attempt,item.answer);
      if(signal.aborted)return;
      const result=numeric===true?{status:'correct',feedback:'The numerical values match.',mistake:'none'}:
        await load('',{task:'check',question:item.question,answer:item.answer,attempt},signal);
      if(signal.aborted||owner!==currentOwner())return;
      setGrade(result);
      if(!readMind().enabled)return;
      updateMind(s=>{
        if(!s.enabled)return;
        const done=result.status==='correct';
        s.difficulty=done?'Challenging':result.status==='incorrect'?'Easy':'Moderate';
        s.progress=[{time:Date.now(),title:topic,question:item.question,status:result.status,mistake:result.mistake},...(s.progress||[])].slice(0,40);
      });
    }catch{if(!signal.aborted)setGrade({status:'Unavailable',feedback:'Try checking again.'});}
    finally{setBusy(false);}
  }
  return <details><summary><b data-level={item.level}>{item.level}</b> {item.question}</summary>
    {item.options?.map(o=><button key={o} aria-pressed={attempt===o} disabled={busy} onClick={()=>{setAttempt(o);setGrade(null);}}>{o}</button>)}
    <input aria-label="Your answer" maxLength={650} disabled={busy} placeholder="Try it yourself" value={attempt} onChange={e=>{setAttempt(e.target.value);setGrade(null);}}/>
    <button disabled={busy||!attempt.trim()} onClick={check}>{busy?'Checking…':'Check my answer'}</button>
    {grade&&<p role="status"><strong>{grade.status}</strong> · {grade.feedback}</p>}
    <details><summary>Hint</summary><MarkdownText content={item.hint}/></details>
    {item.steps.slice(0,steps).map((step,i)=><MarkdownText key={i} content={step}/>)}
    {steps<=item.steps.length?<><button onClick={()=>reveal(steps+1)}>Next step</button>
      <button onClick={()=>reveal(item.steps.length+1)}>Full solution</button></>:<MarkdownText content={item.answer}/>}
    <button onClick={()=>onAsk('Teach the concept behind this problem: '+item.question)}>Review concept</button>
  </details>;
}
