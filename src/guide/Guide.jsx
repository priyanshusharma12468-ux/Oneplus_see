import {Selection} from '../components/Selection.jsx';
import {Writing} from './Writing.jsx';
import {Journey,Finish} from './Journey.jsx';
import './journey.css';
import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Link,Navigate,useLocation,useNavigate,useParams} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Check,ChevronRight,Pause,RotateCcw,Volume2,X} from 'lucide-react';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {useAuth} from '../context/authContextValue.js';
import {loadUserPreferences} from '../utils/preferences.js';
import {steps,courses,route} from './steps.js';
import {read,save} from './progress.js';
import './guide.css';
const Demo=lazy(()=>import('./Demos.jsx'));
const Spotlight=lazy(()=>import('./Spotlight.jsx'));

function Center({user}){
  const [state,set]=useState(()=>read(user));
  const heading=useRef(null);
  useEffect(()=>{heading.current?.focus()},[]);
  const paused=Object.hasOwn(courses,state.course)&&courses[state.course].includes(state.paused);
  return <main className="guide guide-center" tabIndex={-1}>
    <Link to="/settings"><ArrowLeft size={16}/> Settings</Link>
    <div className="guide-line"><LuminousMark size={44}/><div ref={heading} tabIndex={-1}><Writing title="Help & tutorials" caption="Try a feature with sample data."/></div></div>
    {paused&&<Link className="primary" to={route(state.course,state.paused)}>Resume · {steps[state.paused].title}</Link>}
    <Link className="guide-row" to={route('core')}><RotateCcw/>{state.started?'Replay':'Start'} guided tour {state.completed&&<Check/>}<ChevronRight/></Link>
    <h2>Explore a feature</h2>
    {Object.keys(courses).slice(1).map(id=>{
      const {Icon,title}=steps[id];
      return <Link className="guide-row" key={id} to={route(id)}><Icon/>{title}{state.done.includes(id)&&<Check aria-label="Completed"/>}<ChevronRight/></Link>;
    })}
    <button onClick={()=>{if(confirm('Clear tutorial progress and dismissed tips?')){
      set(save(user,{...readEmpty(),offered:true}));
      if(!user)try{sessionStorage.removeItem('guide-finished')}catch{/* optional */}
    }}}>Reset tutorial progress</button>
  </main>;
}
function readEmpty(){return {completed:false,started:false,skipped:false,done:[],hints:[],course:null,last:null,paused:null}}

function Voice({text}){
  const synth=window.speechSynthesis;
  const [voices,list]=useState([]),[name,choose]=useState(''),[status,set]=useState('idle');
  const current=useRef(null);
  useEffect(()=>{
    if(!synth)return;
    const fetch=()=>list(synth.getVoices().filter(v=>v.localService));
    fetch();synth.addEventListener?.('voiceschanged',fetch);
    const hide=()=>{if(document.hidden&&current.current){synth.pause();set('paused')}};
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      synth.removeEventListener?.('voiceschanged',fetch);
      document.removeEventListener('visibilitychange',hide);
      if(current.current){current.current=null;synth.cancel()}
    };
  },[synth]);
  if(!voices.length)return <small>Read along · no local voice</small>;
  function listen(){
    if(status==='playing'){synth.pause();set('paused');return}
    if(status==='paused'){synth.resume();set('playing');return}
    const u=new SpeechSynthesisUtterance(text);
    u.voice=voices.find(v=>v.voiceURI===name)||voices.find(v=>v.lang.startsWith('en'))||voices[0];
    u.lang=u.voice.lang;
    current.current=u;
    u.onend=u.onerror=()=>{if(current.current===u){set('idle');current.current=null}};
    synth.resume();synth.speak(u);set('playing');
  }
  return <><button onClick={listen}><Volume2 size={15}/>{status==='idle'?'Listen':status==='playing'?'Pause audio':'Resume audio'}</button>
    {status==='idle'?<Selection label="Narrator language and voice" value={name} onChange={nextValue=>choose(nextValue)} variant={'search'}
      options={[{value:'',label:'Voice'},...voices.map(v=>({value:v.voiceURI,label:v.lang+' · '+v.name}))]}/>:
    <button onClick={()=>{current.current=null;synth.cancel();set('idle')}}>Mute</button>}</>;
}

function Tour({user,course,id}){
  const navigate=useNavigate();
  const ids=courses[course],index=ids.indexOf(id);
  const step=steps[id],title=useRef(null),root=useRef(null);
  const [local,notice]=useState(false);
  const [prefs]=useState(loadUserPreferences);
  const minimal=matchMedia('(prefers-reduced-motion: reduce)').matches||prefs.motion!=='Full'||prefs.performance==='saver';
  const success=id==='ready';
  const lesson=useLocation().state?.lesson;
  const nested=course!=='core'&&courses.core.includes(lesson);
  const jump=to=>navigate(to,{replace:true,state:nested?{lesson}:null});
  useEffect(()=>{
    const fail=()=>notice(true);
    window.addEventListener('guide-local-only',fail);
    return ()=>window.removeEventListener('guide-local-only',fail);
  },[]);
  useLayoutEffect(()=>{
    if(success){title.current?.focus();return;}
    if(!nested)save(user,course==='core'?{offered:true,started:true,course,paused:id}:{offered:true,course,paused:id});
    title.current?.closest('.guide-card')?.scrollTo(0,0);
    title.current?.focus({preventScroll:true});
    const view=window.visualViewport;
    function resize(){
      if(!root.current||!view)return;
      root.current.style.height=view.height+'px';
      root.current.style.top=view.offsetTop+'px';
    }
    resize();view?.addEventListener('resize',resize);view?.addEventListener('scroll',resize);
    return ()=>{view?.removeEventListener('resize',resize);view?.removeEventListener('scroll',resize)};
  },[id,course,user,success,nested]);
  function exit(skip=false){
    if(nested)return jump(route("core",lesson));
    if(skip)save(user,{paused:null,skipped:course==='core'||read(user).skipped});
    jump(skip?'/home':'/guide');
  }
  function back(){
    if(!index){exit();return}
    jump(route(course,ids[index-1]));
  }
  function next(missing=false){
    const last=missing?read(user).last:id;
    if(index<ids.length-1){
      if(!nested)save(user,{last});
      jump(route(course,ids[index+1]));return;
    }
    if(missing){exit();return}
    if(course==='core'){
      save(user,{paused:null,last,completed:true,skipped:false});
      if(!user)try{sessionStorage.setItem('guide-finished','1')}catch{/* optional */}
    }else{
      const done=[...read(user).done,course];
      save(user,nested?{done}:{paused:null,last,done});
      if(nested)return jump(route('core',lesson));
    }
    jump(route(course,'ready'));
  }
  const keyboardIndex=useRef(index);
  useLayoutEffect(()=>{keyboardIndex.current=index},[index,course]);
  useLayoutEffect(()=>{
    function key(e){
      if(success||e.defaultPrevented||e.target.closest('dialog,input,select,textarea')||document.querySelector('dialog[open]'))return;
      if(e.key==='Escape')exit();
      if(course==='core'&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();
        const from=keyboardIndex.current;
        const to=from+(e.key==='ArrowLeft'?-1:1);
        if(!ids[to])return;
        keyboardIndex.current=to;
        if(to>from)save(user,{last:ids[from]});
        jump(route(course,ids[to]));
        return;
      }
      if(e.key==='ArrowRight')next();
      if(e.key==='ArrowLeft'&&index)back();
    }
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  });
  if(success)return <Finish heading={title}/>;
  if(course==='core')return <Journey {...{id,index,root,title,exit,next,back,Voice,choose:i=>{
    if(i===index+1)next();
    else jump(route(course,ids[i]));
  }}}/>;
  const Icon=step.Icon;
  return <main ref={root} className="guide guide-stage" data-simple={minimal}>
    <header className="guide-line"><LuminousMark size={30} lightweight/><b>Luminous</b><small>Sample only</small>
      <button onClick={()=>exit()} aria-label="Exit and save progress"><X size={18}/></button></header>
    <section className="guide-scene" key={id} aria-label="Interactive example">
      <Suspense fallback={<p>Opening example…</p>}><Demo id={id} next={key=>key==='chat'?next():jump(route({camera:'camera',shopping:'buy',history:'library'}[key]))}/></Suspense>
    </section>
    <section className="guide-card" aria-label="Tour controls" data-guide-card="">
      <div key={id} className="guide-description">
        <div className="guide-line"><Icon/><div tabIndex={-1} ref={title}><Writing title={step.title} caption={step.description}/></div><small>{index+1} / {ids.length}</small></div>

        <div className="guide-line guide-voice"><Voice text={step.title+'. '+step.description}/>
          <button onClick={()=>exit()}><Pause size={14}/>Pause tour</button>
        </div>
      </div>
      <div className="guide-line guide-nav">
        <button onClick={()=>exit(true)}>Skip tour</button>
        {!!index&&<button aria-label="Previous" onClick={()=>jump(route(course,ids[index-1]))}><ArrowLeft size={18}/></button>}
        <button className="primary" onClick={()=>next()}>{index===ids.length-1?'Finish':'Next'}<ArrowRight size={17}/></button>
      </div>
      <details key={'options-'+id}><summary>More options</summary>
        <button onClick={()=>jump(route(course))}>Restart tour</button>
        <Link replace to={step.live}>Leave demo and open {step.title}</Link>
        {local&&<small>Progress saved on this device only.</small>}
      </details>
    </section>
    <Suspense fallback={null}><Spotlight id={id} gesture={step.gesture} minimal={minimal} missing={()=>next(true)}/></Suspense>
  </main>;
}
export default function Guide(){
  const {course,step}=useParams();
  const {user}=useAuth();
  if(!course)return <Center user={user}/>;
  if(!Object.hasOwn(courses,course)||!courses[course].includes(step)&&step!=='ready')return <Navigate replace to="/guide"/>;
  return <Tour course={course} id={step} user={user}/>;
}
