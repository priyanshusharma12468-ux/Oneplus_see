import {Writing} from './Writing.jsx';
import './journey.css';
import {useLayoutEffect,useRef} from 'react';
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
  useLayoutEffect(()=>{
    const el=ref.current;
    const previous=document.activeElement;
    el.showModal();
    return ()=>{el.close();previous?.focus?.({preventScroll:true})};
  },[]);
  function leave(start){
    save(user,start?{started:true,skipped:false}:{skipped:true});
    close();
    if(start)go('/guide/core/camera');
  }
  return <dialog ref={ref} className="journey journey-welcome" aria-label="Welcome to Luminous" onCancel={()=>leave(false)}>
    <div className="journey-center"><LuminousMark size={106} lightweight/>
      <Writing title="Luminous" caption="See, understand and make better decisions with AI."/>
    </div>
    <div className="sun-dots" aria-hidden="true"><i/><i/><i/></div>
    <button className="sun-button" onClick={()=>leave(true)}>Start guided tour <ArrowRight size={18}/></button>
    <button onClick={()=>leave(false)}>Skip for now</button>
  </dialog>;
}
