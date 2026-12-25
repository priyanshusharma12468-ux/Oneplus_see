import {loadUserPreferences} from '../utils/preferences.js';
import {concise,readOutput,evidence} from '../../shared/output.js';
import {ArrowUpRight,GraduationCap} from 'lucide-react';
import {lazy,Suspense,useState,useEffect} from 'react';
import {academic,detectIntent,usefulVideo} from '../../shared/search.js';
import {currentOwner} from '../utils/identity.js';
import {readMind,updateMind} from '../services/intelligence.js';
import {load} from './resources.js';
import {calculate} from './calculate.js';
import Practice from './Practice.jsx';
import Videos from './Videos.jsx';
import './learning.css';
const Chart=lazy(()=>import('./Chart.jsx'));

function useActivity(task,question,answer,revision){
  const [response,set]=useState(null);
  useEffect(()=>{
    if(!task)return;
    const controller=new AbortController();
    const {signal}=controller;
    const mind=readMind();
    const preference=mind.enabled?JSON.stringify({recent:mind.progress?.slice(0,3).map(p=>p.mistake),style:mind.format}):undefined;
    load('',{question:question.slice(0,2200),answer:answer.slice(0,8000),task,preference,difficulty:mind.enabled?mind.difficulty:undefined},signal)
      .then(async result=>{
        if(result.items){
          const valid=await Promise.all(result.items.map(async item=>!item.calculation||await calculate('same',item.calculation,item.answer)!==false));
          result.items=result.items.filter((_,i)=>valid[i]);
        }
        if(!signal.aborted)set({task,revision,result});
      }).catch(()=>{if(!signal.aborted)set({task,revision,result:{}});});
    return ()=>controller.abort();
  },[task,question,answer,revision]);
  return response?.task===task&&response.revision===revision?response.result:null;
}

export default function AnswerTools({restoring=false,question,answer,metadata,output,sources,responseId,onAsk,suggestions=[],active=true,hasTool=false}){
  const [check,setCheck]=useState(null);
  useEffect(()=>{
    let active=true;
    if(/^(?:what is |evaluate |calculate |solve )?[\d .()+*/^?-]{1,120}[?=]?$/i.test(question.trim()))
      calculate('arithmetic',question).then(value=>{if(active)setCheck(value);});
    return ()=>{active=false;};
  },[question]);
  const [prefs]=useState(loadUserPreferences);
  const plan=readOutput(output,question,true);
  const quick=concise(question)||plan?.depth==='quick';
  const kind=plan?.intent||metadata?.intent||detectIntent(question);
  const hasPlot=plan?.blocks.some(b=>['function','chart','diagram'].includes(b.kind));
  const study=academic(kind)||metadata?.practice;
  const canPlot=!hasPlot&&!hasTool&&(study||['science','data','comparison','simulation'].includes(kind)||metadata?.visual);
  const topic=metadata?.topic?.slice(0,140)||question.split('\n')[0].slice(0,140);
  const [owner]=useState(currentOwner);
  const [saved,setSaved]=useState(()=>readMind().solutions?.some(x=>x.answer===answer));
  const [task,start]=useState('');
  const [revision,refresh]=useState(0);
  const [plot,showPlot]=useState(!restoring&&active&&!quick&&canPlot&&((prefs.visuals!=='Text first'&&metadata?.visual)||/\b(graph|plot|chart)\b/i.test(question)));
  const graph=useActivity(plot?'visual':'',question,answer,0);
  const practice=useActivity(task,question,answer,revision);
  const [notice,setNotice]=useState('');
  function ask(action){
    if(owner!==currentOwner())return;
    if(['Shorter','Explain more simply','More detail','Step by step'].includes(action)){
      try {
        const mind=readMind();
        if(mind.enabled||mind.learn)updateMind(s=>{
          if(s.enabled)s.format=action;
          if(s.learn && action!=='Step by step'){
            const style=action==='More detail'?'technical':'simple';
            s.choices=[{style,time:Date.now()},...(s.choices||[])].slice(0,3);
          }
        });
      } catch { /* Storage must never block a follow-up. */ }
    }
    onAsk(action);
  }
  function save(){
    if(owner!==currentOwner())return;
    try{
      const next=updateMind(s=>{
        const list=s.solutions||[];
        s.solutions=saved?list.filter(x=>x.answer!==answer):[{question,answer,id:responseId,output:plan,sources:evidence(sources),time:Date.now()},...list].slice(0,20);
      });
      setSaved(next.solutions.some(x=>x.answer===answer));
    }catch{setNotice('Could not save on this device.');}
  }
  return <div className="learning">
    {check&&<small>Numerical check · {check.input} ≈ {Number(check.value.toPrecision(12))}</small>}
    {plot&&<Suspense fallback={<small>Preparing graph…</small>}>
      {!graph?<small>Preparing visual…</small>:graph.visual?<Chart visual={graph.visual}/>:<small>No supported visual. Include the equation or labeled values.</small>}
    </Suspense>}
    {prefs.practice&&!quick&&!task&&!hasTool&&active&&(metadata?.practice||academic(kind))&&<button className="practice-start" onClick={()=>start('practice')}><GraduationCap size={19}/>Practice similar questions</button>}
    {task&&<section>
      <h3>{task==='mcq'?'Quick quiz':'Practice Similar Questions'}</h3>
      {!practice?<small>Checking exercises…</small>:practice.items?.length?
        practice.items.map(item=><Practice key={item.question} {...{item,topic,owner,onAsk}}/>):<small>No validated questions available.</small>}
      <button onClick={()=>refresh(revision+1)} disabled={!practice}>Generate another set</button>
      <button onClick={()=>start('')}>Close</button>
    </section>}
    {!restoring&&active&&(prefs.videos||/youtube|video/i.test(question))&&!quick&&topic.length>1&&usefulVideo(kind,question)&&<Videos key={topic} topic={topic} owner={owner} onAsk={onAsk} explicit={/\b(youtube|videos?)\b/i.test(question)}/>}
    {prefs.followups&&active&&!quick&&suggestions.length>0&&<div className="learn-chips"><h3>Ask a follow-up</h3>{suggestions.slice(0,4).map(q=><button key={q} onClick={()=>ask(q)}><span dir="auto">{q}</span><ArrowUpRight size={16} aria-hidden="true"/></button>)}</div>}
    <details><summary>Explore answer</summary>
      {[...new Set([...(prefs.related?plan?.actions||[]:[]),'More detail',...(quick?[]:['Shorter','Explain more simply']),
        ...(kind==='specification'?['Full specifications']:[]),...(academic(kind)?['Another method','Try a harder problem']:[])])].slice(0,5).map(q=>
        <button key={q} onClick={()=>ask(q)}>{q}</button>)}
      {study&&<><button onClick={()=>start('practice')}>Practice</button><button onClick={()=>start('mcq')}>Quick quiz</button></>}
      {canPlot&&<button onClick={()=>showPlot(!plot)}>{plot?'Hide visual':'Visualize'}</button>}
      <button onClick={save}>{saved?'Remove bookmark':'Save answer'}</button>
      <button onClick={async()=>{try{if(navigator.share)await navigator.share({text:answer});else{await navigator.clipboard.writeText(answer);setNotice('Copied');}}catch{setNotice('Sharing cancelled.');}}}>Share</button>
      <small>{notice}</small>
    </details>
  </div>;
}
