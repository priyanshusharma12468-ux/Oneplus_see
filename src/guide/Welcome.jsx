import {useEffect,useRef} from 'react';
import {useNavigate} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import {useAuth} from '../context/authContextValue.js';
import {LuminousMark} from '../components/LuminousMark.jsx';
import {save} from './progress.js';
import './guide.css';

export default function Welcome({close}){
  const ref=useRef(null);
  const {user}=useAuth();
  const go=useNavigate();
  useEffect(()=>{
    const el=ref.current;
    const previous=document.activeElement;
    el.showModal();
    return ()=>{el.close();previous?.focus?.({preventScroll:true})};
  },[]);
  function leave(start){
    save(user,start?{started:true,skipped:false}:{skipped:true});
    close();
    if(start)go('/guide/core/ai-search');
  }
  return <dialog ref={ref} className="guide-welcome guide" aria-labelledby="welcome-title" onCancel={()=>leave(false)}>
    <div className="guide-orb"><LuminousMark size={86}/></div>
    <small>GUIDED EXPERIENCE</small>
    <h1 id="welcome-title">Welcome to Luminous</h1>
    <p>Ask a question, scan a laptop and compare your options. Try it all with samples, without sharing a photo.</p>
    <button className="primary" onClick={()=>leave(true)}>Start guided tour <ArrowRight size={18}/></button>
    <button onClick={()=>leave(false)}>Skip for now</button>
  </dialog>;
}
