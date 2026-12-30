import {Selection} from '../components/Selection.jsx';
import {FocusCorners} from '../components/LiveObjectCard.jsx';
import {useState,lazy,Suspense} from 'react';
import {Bookmark,Heart,ArrowUp,Camera} from 'lucide-react';
import {Grid,Editor,Continuation} from '../personal/Home.jsx';
import {defaults,choices} from '../../shared/personal.js';
import {QuestionInput,Shutter} from '../components/GuideControls.jsx';
import {AdaptiveAnswer} from '../interfaces/AdaptiveAnswer.jsx';
import Product from '../shopping/Product.jsx';
import {starter} from '../interfaces/store.js';
import '../styles/shopping.css';
const Panel=lazy(()=>import('../interfaces/Workbench.jsx').then(m=>({default:m.Panel})));
const HistoryCard=lazy(()=>import('../pages/LibraryPage.jsx').then(m=>({default:m.HistoryCard})));
const question='Explain how a laptop processor works.';
function Answer(){
  const [sent,send]=useState(false);
  const [detail,show]=useState(false);
  const [phase,pick]=useState(0);
  return <>
    <form className="guide-line" onSubmit={e=>{e.preventDefault();send(true)}}>
      <QuestionInput readOnly aria-label="Sample question" value={question} className="guide-type"/>
      <button className="primary" aria-label="Send example"><ArrowUp/></button>
    </form>
    {!sent?<p>{question}</p>:<div className="guide-reveal">
      <AdaptiveAnswer question={question} answer="The **processor** runs your programs by repeating three steps. It fetches an instruction, decodes its meaning and executes it."
        output={{version:1,intent:'study',depth:'standard',blocks:[{kind:'takeaway',title:'Instruction cycle',text:'Select a stage to see what happens.'}]}}/>
      <div className="guide-line">{['Fetch','Decode','Execute'].map((label,i)=><button key={label} aria-pressed={phase===i} onClick={()=>pick(i)}>{label} {i===2?'↻':'→'}</button>)}</div>
      <p aria-live="polite">{['Read the next instruction from memory.','Identify the operation and the data it needs.','Perform the operation, then continue the cycle.'][phase]}</p>
      <button onClick={()=>show(!detail)} aria-expanded={detail}>What does a core do?</button>
      {detail&&<p>A core runs a stream of instructions. Multiple cores can work on different tasks at once.</p>}
    </div>}
  </>;
}
function Tool(){
  const [state,set]=useState(()=>starter('emi'));
  return <div className="gi-host"><Panel demo state={state} history={[]} apply={set}/></div>;
}
const actions={'Specifications':'16 GB memory · 512 GB storage','Smart Buying':'Set your budget to see alternatives.','Compare':'Use a second photo to compare laptops.',SeeThrough:'Battery, processor and cooling fan · conceptual','Ask':'What is this laptop good for?'};
function Capture(){
  const [taken,take]=useState(false);
  const [action,pick]=useState('Specifications');
  return <>
    <div className="guide-camera">
      <svg viewBox="0 0 320 164" role="img" aria-label="Sample laptop">
        <defs><linearGradient id="screen" x2="1" y2="1"><stop stopColor="#142262"/><stop offset=".57" stopColor="#516ced"/><stop offset="1" stopColor="#40e3d3"/></linearGradient></defs>
        <rect x="63" y="14" width="194" height="123" rx="9" stroke="#c8deff" strokeWidth="2" fill="#101827"/>
        <rect x="70" y="22" width="180" height="108" rx="4" fill="url(#screen)"/>
        <path d="M70 114 Q190 102 156 60 T250 38 V130 H70" fill="#ccf4ff" opacity=".34"/>
        <path d="M31 137H289L278 146H42Z" fill="#c3d1df"/><path d="M136 137H184L180 141H140Z" fill="#647288"/>
      </svg>
      <FocusCorners bounds={{position:"absolute",inset:"8%",width:"84%",height:"84%",transform:"none"}}/>
      <i key={String(taken)}/>
      {taken&&<b className="guide-reveal">Laptop · Electronics</b>}
    </div>
    {taken?<><div className="guide-line">{Object.keys(actions).map(k=><button key={k} aria-pressed={action===k} onClick={()=>pick(k)}>{k}</button>)}</div><p>{actions[action]}</p><button onClick={()=>take(false)}>Retake</button></>:
      <Shutter aria-label="Capture sample" onClick={()=>take(true)}><Camera/></Shutter>}
  </>;
}
const laptops=[{model:'Air 13',price:48000,weight:1.2,ram:8},{model:'Studio 15',price:68000,weight:1.9,ram:16}];
function Buy(){
  const [need,change]=useState('Laptop for school');
  const [budget,set]=useState(70000),[priority,pick]=useState('Memory'),[flags,toggle]=useState({});
  const p=laptops[budget>=68000&&priority==='Memory'?1:0];
  const flip=k=>()=>toggle({...flags,[p.model+k]:!flags[p.model+k]});
  return <>
    <label>What do you need?<input value={need} onChange={e=>change(e.target.value)} maxLength={80}/></label>
    <label>Budget · ₹{budget.toLocaleString('en-IN')}<input type="range" min="48000" max="85000" step="1000" value={budget} onChange={e=>set(+e.target.value)}/></label>
    <div className="guide-line">{['Memory','Portability'].map(v=><button key={v} aria-pressed={v===priority} onClick={()=>pick(v)}>{v}</button>)}</div>
    <Product demo product={{...p,offers:[{store:'Sample store'}],badges:['Example for '+(need.trim()||'a student')],score:priority==='Memory'&&p.ram===8?70:95,why:p.ram===16?'More memory for multitasking, within your limit.':priority==='Memory'?'Fits your budget with less memory.':'At 1.2 kg, this is the lighter laptop.'}}
      format={n=>'₹'+n.toLocaleString('en-IN')} saved={!!flags[p.model+'s']} liked={!!flags[p.model+'l']} save={flip('s')} like={flip('l')}/>
  </>;
}
function Compare(){
  const [metric,set]=useState('Memory');
  return <><div className="guide-line">{['Memory','Weight','Price'].map(k=><button key={k} aria-pressed={k===metric} onClick={()=>set(k)}>{k}</button>)}</div>
    <div className="guide-pair">{laptops.map(p=><article key={p.model}><b>{p.model}</b><h2>{metric==='Memory'?p.ram+' GB':metric==='Weight'?p.weight+' kg':'₹'+p.price.toLocaleString('en-IN')}</h2><p>{p.ram===8?'Lighter, less RAM':'More RAM, heavier'}</p></article>)}</div>
    <p>{metric==='Memory'?'Studio has twice the memory.':metric==='Weight'?'Air is 700 g lighter.':'Air costs ₹20,000 less.'}</p></>;
}
function Library(){
  const [liked,like]=useState(false),[saved,save]=useState(false),[stage,set]=useState(0);
  return <><HistoryCard><h3>Air 13 · Laptop</h3><div className="guide-line">
    <button aria-pressed={liked} onClick={()=>like(!liked)}><Heart size={16}/>Like</button>
    <button aria-pressed={saved} onClick={()=>save(!saved)}><Bookmark size={16}/>Save</button></div></HistoryCard>
    <button onClick={()=>set((stage+1)%4)}>{['Create My First Collection','Add laptop to My First Collection','Open My First Collection','Close collection'][stage]}</button>
    {stage===3&&<article>My First Collection · Air 13 · 8 GB</article>}</>;
}
function Resume(){
  const [selected,set]=useState(null);
  const [at]=useState(Date.now);
  const rows=['Laptop under ₹70,000',question,'Loan calculator'].map((title,i)=>({id:String(i),at,title,data:{kind:['shopping','chat','tools'][i]}}));
  return selected?<><button onClick={()=>set(null)}>Back to examples</button>{selected==='0'?<Buy/>:selected==='1'?<Answer/>:<Tool/>}</>:<Continuation rows={rows} onTry={row=>set(row.id)}/>;
}
function Quick(){
  const [list,set]=useState(defaults),[editing,edit]=useState(false);
  return <><Grid ids={list} preview/><button onClick={()=>edit(true)}>Edit shortcuts</button>
    {editing&&<Editor demo ids={list} close={()=>edit(false)} save={v=>{set(v);edit(false)}}/>}</>;
}
function Personal(){
  const [prefs,set]=useState({theme:'light',accent:'Ocean',typeScale:'Default',glass:'Balanced',motion:'Full',responseDetailLevel:'balanced'});
  const color=['#6353cf','#6c42bf','#03669c','#04765c','#af4715','#b62e56','#444'][choices.accent.indexOf(prefs.accent)];
  return <><article key={prefs.motion} className={prefs.motion==='Full'?'guide-reveal':''} style={{background:prefs.theme==='dark'?'#111':'#fff',color:prefs.theme==='dark'?'white':'black',borderColor:color,boxShadow:prefs.glass==='Minimal'?'none':'inset 0 0 '+(prefs.glass==='Full'?80:30)+'px '+color+'35',fontSize:[16,14,18,21][choices.typeScale.indexOf(prefs.typeScale)]}}>
    <b style={{background:color,color:'white',padding:4}}>Sample answer</b><p>A CPU runs instructions.{prefs.responseDetailLevel!=='concise'&&' It processes data.'}{prefs.responseDetailLevel==='detailed'&&' Its cores can divide up the work.'}</p></article>
    {Object.keys(prefs).map((k,i)=><div className="choice-field" key={k}>{['Theme','Accent','Text size','Glass','Motion','Answer length'][i]}<Selection label={['Theme','Accent','Text size','Glass','Motion','Answer length'][i]} value={prefs[k]} onChange={nextValue=>set({...prefs,[k]:nextValue})} variant={k==='theme'?'theme':k==='accent'?'swatches':undefined}
      options={choices[k]}/></div>)}
    <button onClick={()=>import('../utils/feedback.js').then(m=>m.triggerHaptic('tap'))}>Try haptics if enabled</button></>;
}
function Live(){
  const [mic,mute]=useState(true),[video,toggle]=useState(true),[ended,end]=useState(false);
  if(ended)return <button onClick={()=>end(false)}>Restart sample</button>;
  return <><article><h2>Live · simulation</h2>
    <p aria-live="polite">{mic?'Microphone on':'Muted'} · {video?'Camera on':'Camera paused'}</p></article>
    <div className="guide-line">
      <button aria-pressed={!mic} onClick={()=>mute(!mic)}>{mic?'Mute mic':'Unmute'}</button>
      <button aria-pressed={!video} onClick={()=>toggle(!video)}>{video?'Pause camera':'Resume camera'}</button>
      <button onClick={()=>end(true)}>End</button>
    </div>
  </>;
}
function Extra({id}){
  const [index,set]=useState(0);
  const list={inside:['Battery · stores energy','Fan · moves warm air','Processor · executes instructions'],angles:['Front','Front right','Right','Back right','Back','Back left','Left','Front left','Top'],translate:['Hello','नमस्ते','Bonjour'],ocr:['2x + 4 = 10','Recognized text · 2x + 4 = 10'],voice:['Tap the mic · sample only','Explain how a laptop works','Review your words before sending']}[id];
  return <article>
    {id==='inside'&&<div className="guide-board">{list.map((label,i)=><button key={i} aria-pressed={i===index} onClick={()=>set(i)}>{label.split(' · ')[0]}</button>)}</div>}
    {id==='angles'&&<><progress aria-label="Sample scan coverage" max="9" value={index+1}/><div style={{fontSize:48,textAlign:'center',transform:'rotate('+index*45+'deg)'}}>{index===8?'⊙':'↑'}</div></>}
    {id==='translate'&&<div className="guide-line">{['English','Hindi','French'].map((label,i)=><button key={i} onClick={()=>set(i)} aria-pressed={i===index}>{label}</button>)}</div>}
    {id==='ocr'&&<p style={{fontFamily:'cursive',fontSize:32,transform:'rotate(-4deg)',padding:15}}>2x + 4 = 10</p>}
    {id==='voice'&&<QuestionInput aria-label="Example dictation" readOnly value={index?list[1]:''}/>}
    <h2>{list[index]}</h2><button onClick={()=>set((index+1)%list.length)}>{id==='translate'?'Switch language':id==='angles'?'Capture angle '+(index+1)+'/9':'Next example'}</button></article>;
}
const demos={live:Live,answer:Answer,tools:Tool,camera:Capture,buy:Buy,compare:Compare,library:Library,continue:Resume,'quick-actions':Quick,personalization:Personal};
export default function Demo({id,next}){
  const Example=demos[id]||Extra;
  return <Suspense fallback={<p>Opening sample…</p>}>
    {id==='ai-search'?<Grid ids={defaults} onTry={key=>next(key)}/>:<div data-tour={id} className="guide-sample"><Example id={id}/></div>}
  </Suspense>;
}
