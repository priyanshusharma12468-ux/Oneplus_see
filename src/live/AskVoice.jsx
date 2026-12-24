import {useEffect,useRef,useState,lazy,Suspense} from 'react';
import {createPortal} from 'react-dom';
import {Mic,Square,AudioLines} from 'lucide-react';
import './live.css';

const LiveDialog=lazy(()=>import('./LiveDialog.jsx'));

export default function AskVoice({onText,onCapture,dictationOnly=false,disabled=false}){
  const recognition=useRef(null);
  const [listening,setListening]=useState(false);
  const [notice,setNotice]=useState('');
  const [open,setOpen]=useState(false);

  useEffect(()=>{
    function stop(){
      const active=recognition.current;
      recognition.current=null;
      active?.abort();
    }
    function hide(){if(document.hidden){stop();setListening(false);}}
    document.addEventListener('visibilitychange',hide);
    return ()=>{stop();document.removeEventListener('visibilitychange',hide);};
  },[]);
  useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>setNotice(''),4800);
    return ()=>clearTimeout(timer);
  },[notice]);

  function dictate(){
    if(recognition.current){recognition.current.stop();return;}
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech){setNotice('Dictation is unavailable here. Try your keyboard microphone.');return;}
    setNotice('');
    const speech=new Speech();
    speech.lang=navigator.language;
    recognition.current=speech;
    speech.onresult=e=>{
      if(recognition.current===speech)onText(e.results[0][0].transcript.trim());
    };
    speech.onend=()=>{
      if(recognition.current!==speech)return;
      recognition.current=null;
      setListening(false);
    };
    speech.onerror=()=>{
      if(recognition.current===speech)setNotice('Could not hear you. Check microphone access and try again.');
      speech.onend();
    };
    try{setListening(true);speech.start();}catch{speech.onerror();}
  }

  return <>
    <div className="ask-voice">
      <button type="button" disabled={disabled} aria-label={listening?'Stop dictation':'Dictate a question'} aria-pressed={listening} onClick={dictate}>
        {listening?<Square size={15} fill="currentColor"/>:<Mic size={18}/>}
      </button>
      {!dictationOnly&&<button type="button" className="live-launch" aria-label="Start Luminous Live" disabled={disabled||listening} onClick={()=>{setOpen(true);}}>
        <AudioLines size={18}/><span>Live</span>
      </button>}
    </div>
    {(notice||listening)&&createPortal(<div role="status" className="voice-notice">{notice||'Listening… Tap stop to finish.'}</div>,document.body)}
    {open&&createPortal(<Suspense fallback={<button className="voice-notice" onClick={()=>{setOpen(false);}}>Opening Live… Cancel</button>}>
      <LiveDialog onCapture={onCapture} onExit={()=>{setOpen(false);}}/>
    </Suspense>,document.body)}
  </>;
}
