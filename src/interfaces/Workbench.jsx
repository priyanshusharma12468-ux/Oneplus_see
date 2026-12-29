import {Hint} from '../guide/Offer.jsx';
import {dismiss} from '../personal/activity.js';
import {useActivity,useResume} from '../personal/useActivity.js';
import {Component,Suspense,useState,useRef,useEffect,useMemo} from 'react';
import {Bookmark,Copy,Expand,RotateCcw,Undo2,Minimize,Share2,Download} from 'lucide-react';
import {createPortal} from 'react-dom';
import {compile,snapshot} from '../../shared/interfaces.js';
import {revision} from '../../shared/interfaceIntent.js';
import {currentOwner} from '../utils/identity.js';
import {readMind} from '../services/intelligence.js';
import {load} from '../learning/resources.js';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {Controls,Table,Playback,Exercise,Results,Ranking} from './Controls.jsx';
import {compute} from './compute.js';
import {starter,readTools,saveTool,mergePlan,initialState,exportFile} from './store.js';
import Plot,{MapView} from './Plot.jsx';
import './tools.css';

// Keep recently built specs in memory so reopening the same response is free.
const recent=new Map();
const labels={controls:'Inputs',plot:'Visual',result:'Results',ranking:'Ranking',playback:'Simulation',formula:'How it works',steps:'Steps',notes:'Notes',table:'Data',exercise:'Practice',map:'Connections'};
const blocks={
  controls:Controls,table:Table,result:Results,ranking:Ranking,playback:Playback,exercise:Exercise,
  plot:Plot,map:({plan})=><MapView nodes={plan.notes} chart={plan.chart}/>,
  formula:({definition})=><details><summary>How it works</summary>{definition.formula}</details>,
  steps:({plan})=><ol>{plan.notes.map((n,i)=><li key={i}>{n}</li>)}</ol>,
  notes:({plan})=><details><summary>Notes</summary>{plan.notes.map((n,i)=><p key={i}>{n}</p>)}</details>
};
class SafeBlock extends Component{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<small>This component could not be displayed.</small>:this.props.children;}
}
export function Panel({demo,state,apply,save,history,restore,revise,busy,onAsk}){
  const {spec,values,rows,step}=state;
  const plan=spec.plan;
  const {definition,bindings}=useMemo(()=>compile(spec),[spec]);
  const [playing,toggle]=useState(false);
  const [tab,select]=useState('');
  const [edit,setEdit]=useState('');
  const [wide,expand]=useState(false);
  const [share,preview]=useState(false);
  const [feedback,notify]=useState('');
  const panel=useRef(null);
  useEffect(()=>{if(wide)panel.current?.showModal();},[wide]);
  const output=useMemo(()=>{
    try{return compute(plan.tool,values,rows);}catch(e){return {error:e.message};}
  },[plan.tool,values,rows]);
  const length=output.steps?.length||0;
  useEffect(()=>{
    if(!playing||step>=length-1||busy)return;
    const timer=setTimeout(()=>apply({...state,step:step+1},false),length>60?75:650);
    return ()=>clearTimeout(timer);
  },[playing,state,step,length,apply,busy]);
  useEffect(()=>{
    const pause=()=>{if(document.hidden)toggle(false);};
    const escape=e=>{if(e.key==='Escape')expand(false);};
    document.addEventListener('visibilitychange',pause);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('visibilitychange',pause);document.removeEventListener('keydown',escape);};
  },[]);
  function update(patch){
    toggle(false);preview(false);notify('');
    apply({...state,step:0,...patch});
  }
  function changeChart(chart){
    const next={...spec,plan:{...plan,chart}};
    update({spec:next,step});
  }
  const compact=plan.compact&&!output.error&&plan.blocks.some(k=>['result','ranking'].includes(k));
  const active=plan.blocks.includes(tab)?tab:plan.blocks[0];
  const summary=JSON.stringify({title:plan.title,results:output.stats,ranking:output.ranking,schedule:output.schedule,
    ...(plan.items.length&&{completed:state.answers.filter(a=>a>=0).length}),...(plan.tool==='graph'&&{expression:values.expression})},null,2);
  const props={...state,plan,definition,output,update,playing:playing&&step<length-1,toggle,changeChart};
  const body=<section className="gi-panel learning">
    <header><div><small>Interactive · {history.length+1}</small><h3>{plan.title}</h3></div>
      {!demo&&<button aria-label={wide?'Collapse':'Expand'} onClick={()=>expand(!wide)}>{wide?<Minimize/>:<Expand/>}</button>}
    </header>
    {compact?<button onClick={()=>update({spec:{...spec,plan:{...plan,compact:false}}})}>Show controls</button>:<p>{plan.description}</p>}
    {definition.columns||Object.keys(values).length?<small>Check the starting values. Unspecified inputs are examples.</small>:null}
    {!compact&&plan.layout==='tabs'&&<div className="gi-rail">{plan.blocks.map(k=><button key={k} aria-pressed={active===k} onClick={()=>select(k)}>{labels[k]}</button>)}</div>}
    {output.error&&<p role="alert">{output.error}</p>}
    <div className={'gi-body gi-'+plan.layout}>
      {bindings.map(({type})=>{
        if(compact&&!['result','ranking'].includes(type)||!compact&&plan.layout==='tabs'&&active!==type||output.error&&!['controls','table','formula','notes','steps'].includes(type))return null;
        const Block=blocks[type];
        return <div key={type} className={'gi-block gi-'+type}><SafeBlock><Suspense fallback={<small>Drawing…</small>}><Block {...props}/></Suspense></SafeBlock></div>;
      })}
    </div>
    {!demo&&<>
    {spec.sources.map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer">Source {i+1} · {new URL(url).hostname}</a>)}
    <div className="gi-rail">
      <button disabled={!!output.error} onClick={()=>save(state)}><Bookmark/>Save</button>
      <button disabled={!history.length} onClick={()=>{toggle(false);restore(history.length-1);}}><Undo2/>Undo</button>
      <button onClick={()=>{toggle(false);apply(initialState(spec));}}><RotateCcw/>Reset</button>
      <button disabled={!!output.error} onClick={()=>save(state,true)}><Copy/>Duplicate</button>
    </div>
    <details><summary>Versions and export</summary>
      {history.map((item,i)=><button key={i} onClick={()=>{toggle(false);restore(i);}}>v{i+1} · {item.spec.plan.title}</button>)}
      <button disabled={!!output.error} onClick={()=>preview(!share)}><Share2/>Preview results</button>
      <button disabled={!!output.error} onClick={()=>exportFile(summary,'luminous-results.json')}><Download/>Export results</button>
      {share&&<><pre>{summary}</pre><button onClick={async()=>{
        try{if(navigator.share)await navigator.share({text:summary});else await navigator.clipboard.writeText(summary);notify('Results shared or copied.');}
        catch{notify('Sharing cancelled or unavailable.');}
      }}>Share these results</button></>}
      {!['quiz','cards','diagram'].includes(plan.tool)&&<button onClick={async()=>{
        const url=new URL('/chat',location.origin);
        url.searchParams.set('tool',plan.tool);
        try{
          if(navigator.share)await navigator.share({url:url.href});
          else await navigator.clipboard.writeText(url.href);
          notify('Shared the blank tool without your values.');
        }catch{notify('Sharing cancelled or unavailable.');}
      }}>Share blank tool</button>}
      {feedback}
    </details>
    <form onSubmit={e=>{e.preventDefault();if(edit.trim()){toggle(false);revise(edit);setEdit('');}}}>
      <input aria-label="Modify this tool" value={edit} onChange={e=>setEdit(e.target.value)} maxLength={500} placeholder="Change this tool…"/>
      <button disabled={!edit.trim()||busy}>Apply</button>
    </form>
    <small>Changes use Gemini. Local input adjustments stay on this device.</small>
    <div className="gi-rail">{plan.suggestions.map((q,i)=><button key={i} onClick={()=>revision.test(q)?revise(q):onAsk(q)}>{q}</button>)}</div>
    </>}
  </section>;
  return wide?createPortal(<dialog aria-label={plan.title} ref={panel} className="gi-host gi-wide" onCancel={()=>expand(false)}>{body}</dialog>,document.body):body;
}

export default function Workbench({request,template,onAsk,library=false,onClose}){
  const [owner]=useState(currentOwner);
  const [saved,setSaved]=useState(readTools);
  const row=useResume('tools');
  const [state,set]=useState(()=>{
    const requested=new URLSearchParams(location.search).get('savedTool');
    if(requested)return saved.find(x=>x.spec.id===requested)||null;
    const savedTool=saved.find(x=>x.spec.id===row?.data.tool);
    let draft;
    try{draft=snapshot.safeParse(row?.data.values)}catch{return savedTool||null}
    if(draft.success&&draft.data.spec.id===row?.data.tool)return draft.data;
    return savedTool||(template?starter(template):null);
  });
  const [removed,setRemoved]=useState(null);
  const stored=saved.find(x=>x.spec.id===state?.spec.id);
  const isSaved=Boolean(stored);
  useActivity('tools',state&&removed!==state.spec.id?{kind:'tools',tool:state.spec.id,saved:isSaved,values:stored===state?undefined:state}:null,state?.spec.plan.title,null,row);
  const [history,versions]=useState([]);
  const [busy,wait]=useState(false);
  const [status,notice]=useState(template&&!state?'Unknown tool. Ask a question below to create one.':'');
  const latest=useRef(state);
  const pending=useRef(null);
  const [revisionText,change]=useState(null);
  const libraryRef=useRef(null);
  useEffect(()=>{if(library)libraryRef.current?.scrollIntoView({block:'nearest'});},[library]);
  const id=request?.id;
  const question=request?.question;
  const answer=request?.answer;
  function apply(next,record=true){
    if(record&&latest.current){
      const old=latest.current;
      versions(h=>[...h.slice(-11),old]);
    }
    latest.current=next;
    set(next);
  }
  function restore(i){apply(history[i],false);versions(history.slice(0,i));}
  function save(entry,copy=false){
    try{
      const next=copy?{...entry,spec:{...entry.spec,id:crypto.randomUUID(),plan:{...entry.spec.plan,title:(entry.spec.plan.title.slice(0,110)+' copy')}}}:entry;
      setSaved(saveTool(owner,next.spec.id,next));setRemoved(null);notice(copy?'Copy saved in this browser.':'Saved in this browser.');
    }catch{notice('Unable to save. Check your inputs and browser storage.');}
  }
  useEffect(()=>{
    const edit=revisionText?.id===id?revisionText?.text:null;
    const q=edit||question;
    if(!q)return;
    const controller=new AbortController();
    const {signal}=controller;
    pending.current=controller;
    async function run(){
      await Promise.resolve();
      if(signal.aborted||owner!==currentOwner())return;
      const cacheKey=JSON.stringify([owner,id]);
      if(!edit&&id&&recent.has(cacheKey)){
        apply(initialState(recent.get(cacheKey)),false);
        versions([]);wait(false);notice('');
        return;
      }
      const current=latest.current;
      const old=current&&(edit||revision.test(q))?current:null;
      wait(true);notice('');
      if(!old){apply(null,false);versions([]);}
      try{
        const mind=readMind();
        const {spec}=await load('/interface',{question:q.slice(0,4000),answer:answer?.slice(0,8000)||'',previous:old?.spec,
          preference:mind.enabled?mind.format:undefined},signal);
        if(signal.aborted||owner!==currentOwner())return;
        if(!spec)throw Error();
        const next=mergePlan(old?latest.current:null,spec);
        if(id){
          if(recent.size>=12)recent.delete(recent.keys().next().value);
          recent.set(cacheKey,next.spec);
        }
        apply(next,!!old);
      }catch{
        if(!signal.aborted)notice(old?'Could not apply that change. Your previous tool is intact.':'No supported interactive tool was returned. You can still use the text answer.');
      }finally{if(!signal.aborted)wait(false);}
    }
    run();
    return ()=>controller.abort();
  },[id,question,answer,revisionText,owner]);
  function stop(){pending.current?.abort();wait(false);}
  return <div className="gi-host">
    {library&&<div ref={libraryRef} className="gi-panel"><header><h3>Saved tools</h3><button onClick={onClose}>Close</button></header>
      <small>Saved here in this browser. Guest tools last for this tab.</small>
      {!saved.length&&<p>Save a calculator or activity to reopen it here.</p>}
      {saved.map(entry=><div className="gi-rail" key={entry.spec.id}>
        <button onClick={()=>{stop();versions([]);apply(snapshot.parse(entry),false);notice('');}}>{entry.spec.plan.title}</button>
        <button onClick={()=>{if(confirm('Remove this saved tool?')){setSaved(saveTool(owner,entry.spec.id));setRemoved(entry.spec.id);dismiss('tools:'+entry.spec.id);}}}>Remove</button></div>)}</div>}
    {busy&&<div className="gi-rail" role="status"><LuminousMark state="processing"/>Preparing your tool…<button onClick={stop}>Cancel</button></div>}
    {status&&<p role="status">{status}</p>}
    {state&&!busy&&<Hint id="tools">Change an input to recalculate. Save a copy to reuse your setup.</Hint>}
    {state&&<Panel key={state.spec.id} {...{state,apply,save,history,restore,busy,onAsk}} revise={text=>change({id,text})}/>}
  </div>;
}
