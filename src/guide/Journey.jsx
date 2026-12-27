import {useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Bookmark,Box,Camera,Check,Clock,FileText,Folder,Heart,Image,MessageCircle,Pause,Play,Scale,SlidersHorizontal,Sparkles,Tag,Zap} from 'lucide-react';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {loadUserPreferences,saveUserPreferences} from '../utils/preferences.js';
import {LessonDeck} from './LessonDeck.jsx';
import {Writing} from './Writing.jsx';

const lessons={
  camera:['Scan & Understand','Point your camera at something to learn about it.',[[Box,'Identify'],[FileText,'Learn'],[Sparkles,'Explore']]],
  'ai-search':['Get AI Assistance','Ask a question and get a clear answer.',[[MessageCircle,'Ask anything'],[Image,'See visual explanations'],[Zap,'Try an example']]],
  buy:['Smart Buying','Find products that fit your budget.',[[Tag,'Set a budget'],[Sparkles,'Find matches'],[Heart,'Save your picks']]],
  compare:['Compare Easily','See what sets two options apart.',[[Scale,'Compare side by side'],[SlidersHorizontal,'Check key specs'],[Check,'Weigh the trade-offs']]],
  library:['Save & Organize','Keep your favorite discoveries in one place.',[[Bookmark,'Save a result'],[Folder,'Organize your finds'],[Clock,'Reopen past scans']]],
  personalization:['Make it yours','Choose what interests you.']
};
const cards=[
  ['camera',Camera,'#ffc097'],['ai-search',Sparkles,'#c7b2ff'],['buy',Tag,'#8ae2c3'],
  ['compare',Scale,'#99caff'],['library',Bookmark,'#ffaac6']
].map(([key,icon,color])=>[key,lessons[key][0],icon,color]);

const topics=[['Technology','Tech & Gadgets'],['Fashion','Fashion & Style'],['Education','Study & Learning'],['Shopping','Shopping'],['Food','Food & Health'],['Travel','Travel & Places']];

function Interests({next}){
  const [selected,set]=useState(()=>loadUserPreferences().interests);
  return <form id="guide-interests" className="journey-topics" onSubmit={e=>{
    e.preventDefault();saveUserPreferences({interests:selected});next();
  }}>
    {topics.map(([id,name],i)=>{
      const on=selected.includes(id);
      return <button type="button" key={id} aria-pressed={on} onClick={()=>set(on?selected.filter(t=>t!==id):[...selected,id])}>
        <i style={{'--x':[-834,-997,-834,-1004,-834,-969][i],'--y':[-381,-377,-498,-499,-616,-615][i]}}/>
        <span>{on&&<Check size={14}/>}</span>{name}
      </button>;
    })}
  </form>;
}

export function Finish({heading}){
  return <main className="journey journey-end" ref={heading} tabIndex={-1}>
    <div className="journey-center">
      <div className="journey-ring"><LuminousMark size={88} lightweight/><Check/></div>
      <Writing title="You’re all set!" caption="Start exploring with Luminous."/>
    </div>
    <Link replace to="/home" className="sun-button">Open Luminous <ArrowRight/></Link>
    <Link replace to="/guide" className="sun-outline"><Play size={18}/> Explore tutorials</Link>
  </main>;
}

export function Journey({id,index,root,title,exit,next,back,Voice,choose}){
  const [name,caption,features]=lessons[id];
  const personal=id==='personalization';
  return <main ref={root} className="journey lesson-tour" style={{'--accent':cards[index]?.[3]||'#ffc097'}}>
    <div className="journey-top">
      <button aria-label="Back" onClick={back}><ArrowLeft/></button>
      <button aria-label="Pause tour" onClick={()=>exit()}><Pause size={17}/></button>
      <button onClick={()=>exit(true)}>Skip</button>
    </div>
    <div className="journey-progress">
      {[0,1,2,3,4].map(i=><i key={i} className={i<=index?'lit':''}/>)}
      <small aria-live="polite">{personal?'Personalize':(index+1)+' of 5'}</small>
    </div>
    <section className={'journey-page '+(personal?'personal':'')} tabIndex={-1} ref={title} aria-label={name}>
      {!personal&&<LessonDeck cards={cards} index={index} choose={choose}/>}
      <Writing key={'copy-'+id} title={name} caption={caption}/>
      {personal?<Interests next={next}/>:<div key={id} className={'journey-list '+(index===0?'trio':'')}>
        {features.map(([Icon,label])=><Link key={label} replace state={{lesson:id}} to={'/guide/'+id+'/'+id}><Icon/>{label}</Link>)}
      </div>}
    </section>
    <div className="journey-voice" key={'voice-'+id}><Voice text={name+'. '+caption}/></div>
    <footer><button aria-label="Previous" onClick={back}><ArrowLeft/></button>
      {personal?<button className="sun-button" form="guide-interests">Save &amp; finish <Check/></button>:
        <button className="sun-button" onClick={()=>next()}>Next <ArrowRight/></button>}
    </footer>
  </main>;
}
