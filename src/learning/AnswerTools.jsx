import {unique} from '../../shared/recommendations.js';
import FolderSheet from '../components/FolderSheet.jsx';
import {folders} from '../personal/catalog.js';
import {loadUserPreferences} from '../utils/preferences.js';
import {concise,readOutput,evidence} from '../../shared/output.js';
import {ArrowUpRight,GraduationCap,Sparkles,Lightbulb,ListPlus,Bookmark,Share2,ChartLine,Brain,ArrowRight} from 'lucide-react';
import {lazy,Suspense,useState,useEffect,useRef} from 'react';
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

export default function AnswerTools({restoring=false,question,answer,metadata,output,sources,responseId,onAsk,onRegenerate,suggestions=[],active=true,hasTool=false}){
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
  const [saved,setSaved]=useState(()=>readMind().solutions?.some(x=>x.answer===answer&&x.saved!==false));
  const [task,start]=useState('');
  const [revision,refresh]=useState(0);
  const [plot,showPlot]=useState(!restoring&&active&&!quick&&canPlot&&((prefs.visuals!=='Text first'&&metadata?.visual)||/\b(graph|plot|chart)\b/i.test(question)));
  const graph=useActivity(plot?'visual':'',question,answer,0);
  const practice=useActivity(task,question,answer,revision);
  const [notice,setNotice]=useState('');
  const speech=useRef(null);
  const [reading,setReading]=useState(false);
  const [entry,setEntry]=useState(()=>readMind().solutions?.find(x=>x.answer===answer));
  const [filing,fileInto]=useState(false);
  useEffect(()=>()=>{if(speech.current){speech.current=null;window.speechSynthesis?.cancel()}},[answer]);
  function speak(){
    if(reading){speech.current=null;window.speechSynthesis.cancel();setReading(false);return}
    const utterance=new SpeechSynthesisUtterance(answer);
    speech.current=utterance;
    utterance.onend=utterance.onerror=()=>{if(speech.current===utterance){speech.current=null;setReading(false)}};
    setReading(true);
    window.speechSynthesis.speak(utterance);
  }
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
  function save(patch){
    if(owner!==currentOwner())return;
    try{
      const next=updateMind(s=>{
        const list=s.solutions||[];
        const others=list.filter(x=>x.answer!==answer);
        const record=list.find(x=>x.answer===answer)||{question,answer,id:responseId,output:plan,sources:evidence(sources),time:Date.now()};
        const next={...record,...patch,saved:patch?(record.saved??(saved||!patch.liked)):!saved};
        if(!next.saved&&folders().some(f=>f.items.includes('answer:'+next.time)))throw Error('Remove from collections first.');
        if(others.length>=20)throw Error('Remove a study answer before saving another.');
        s.solutions=next.saved||next.liked||next.flagged?[next,...others]:others;
      });
      const stored=next.solutions.find(x=>x.answer===answer);
      setEntry(stored);
      setSaved(!!stored&&stored.saved!==false);
      setNotice(stored?'Saved in your study library.':'Removed from your study library.');
    }catch(err){setNotice(err.message||'Could not save on this device.');}
  }
  const extra=[...new Set([
    ...(prefs.related?plan?.actions||[]:[]),...(!quick?['Shorter']:[]),
    ...(kind==='specification'?['Full specifications']:[]),
    ...(academic(kind)?['Another method','Try a harder problem']:[])
  ])].filter(q=>!['Simplify','Show an example','More detail'].includes(q));
  return <div className="learning">
    {check&&<small>Numerical check · {check.input} ≈ {Number(check.value.toPrecision(12))}</small>}
    {plot&&<Suspense fallback={<small>Preparing graph…</small>}>
      {!graph?<small>Preparing visual…</small>:graph.visual?<Chart visual={graph.visual}/>:<small>No supported visual. Include the equation or labeled values.</small>}
    </Suspense>}
    {prefs.practice&&!quick&&!task&&!hasTool&&active&&study&&<button className="practice-start" onClick={()=>start('practice')}><GraduationCap size={19}/>Practice similar questions</button>}
    {task&&<section>
      <h3>{task==='mcq'?'Quick quiz':'Practice Similar Questions'}</h3>
      {!practice?<small>Checking exercises…</small>:practice.items?.length?
        practice.items.map(item=><Practice key={item.question} {...{item,topic,owner,onAsk}}/>):<small>No validated questions available.</small>}
      <button onClick={()=>refresh(revision+1)} disabled={!practice}>Generate another set</button>
      <button onClick={()=>start('')}>Close</button>
    </section>}
    {!restoring&&active&&(prefs.videos||/youtube|video/i.test(question))&&!quick&&topic.length>1&&usefulVideo(kind,question)&&<Videos key={topic} topic={topic} owner={owner} onAsk={onAsk} explicit={/\b(youtube|videos?)\b/i.test(question)}/>}
    {prefs.followups&&active&&!quick&&suggestions.length>0&&<div className="learn-chips"><h3>Ask a follow-up</h3>{unique(suggestions,{videos:prefs.videos}).slice(0,4).map(q=><button key={q} onClick={()=>ask(q)}><span dir="auto">{q}</span><ArrowUpRight size={16} aria-hidden="true"/></button>)}</div>}
    <div className="answer-actions" role="group" aria-label="Answer actions">
      <div className="answer-cards">
        <button type="button" onClick={()=>ask('Explain more simply')}><Sparkles aria-hidden="true"/>Simplify</button>
        {prefs.examples&&<button type="button" className="answer-example" onClick={()=>ask('Show an example')}><Lightbulb aria-hidden="true"/>Show an example</button>}
        <button type="button" onClick={()=>ask('More detail')}><ListPlus aria-hidden="true"/>More detail</button>
        {canPlot&&<button type="button" aria-pressed={plot} onClick={()=>showPlot(!plot)}><ChartLine aria-hidden="true"/>{plot?'Hide visual':'Visualize'}</button>}
        {study&&prefs.practice&&(quick||hasTool)&&<button type="button" onClick={()=>start('practice')}><GraduationCap aria-hidden="true"/>Practice</button>}
        {study&&prefs.practice&&<button type="button" onClick={()=>start('mcq')}><Brain aria-hidden="true"/>Quick quiz</button>}
        {unique(extra,{videos:prefs.videos}).map(q=><button type="button" key={q} onClick={()=>ask(q)}><ArrowRight aria-hidden="true"/>{q}</button>)}
      </div>
      <div className="answer-utilities">
        <button type="button" aria-label={saved?'Remove bookmark':'Save answer'} aria-pressed={!!saved} onClick={()=>save()}><Bookmark fill={saved?'currentColor':'none'}/></button>
        <button type="button" aria-label="Share" onClick={async()=>{try{if(navigator.share)await navigator.share({text:answer});else{await navigator.clipboard.writeText(answer);setNotice('Copied');}}catch{setNotice('Sharing cancelled.');}}}><Share2/></button>
      </div>
    </div>
    {active&&<details className="answer-more">
      <summary>More actions</summary>
      <div>
        {typeof window.SpeechSynthesisUtterance==='function'&&<button type="button" onClick={speak}>{reading?'Stop reading':'Read aloud'}</button>}
        <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(answer);setNotice('Copied');}catch{setNotice('Copy unavailable. Select the answer to copy it.');}}}>Copy answer</button>
        {question&&onAsk&&<button type="button" onClick={onRegenerate||(()=>ask(question))}>Regenerate</button>}
        <button type="button" aria-pressed={!!entry?.liked} onClick={()=>save({liked:!entry?.liked})}>{entry?.liked?'Unlike':'Like'}</button>
        <button type="button" aria-pressed={!!entry?.flagged} onClick={()=>save({flagged:!entry?.flagged})}>{entry?.flagged?'Remove flag':'Flag as incorrect locally'}</button>

      </div>
    </details>}
    {saved&&entry&&<button type="button" onClick={()=>fileInto(true)}>Change collection</button>}
    {filing&&entry&&<FolderSheet item={'answer:'+entry.time} close={()=>fileInto(false)} onSaved={()=>setNotice('Collections updated')}/>}
    {notice&&<small role="status">{notice}</small>}
  </div>;
}
