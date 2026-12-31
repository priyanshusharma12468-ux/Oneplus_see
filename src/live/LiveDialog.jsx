import {useEffect,useRef,useState} from 'react';
import {Mic,MicOff,Video,VideoOff,PhoneOff,AudioLines,X} from 'lucide-react';
import {startLive} from './session.js';

export default function LiveDialog({onExit,onCapture}){
  const modal=useRef(null);
  const video=useRef(null);
  const session=useRef(null);
  const [state,setState]=useState({});
  const {ready,phase,question,answer,muted,notice,error}=state;
  useEffect(()=>{
    const el=modal.current;
    el.showModal();
    function stop(){
      if(!session.current)return;
      session.current.close();
      session.current=null;
      setState({error:'Live stopped when you left the page.'});
    }
    function hide(){if(document.hidden)stop();}
    window.addEventListener('pagehide',stop);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      session.current?.close();
      el.close();
      window.removeEventListener('pagehide',stop);
      document.removeEventListener('visibilitychange',hide);
    };
  },[]);
  function begin(){
    if(!window.AudioContext||!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){
      setState({error:'Live requires a secure connection and a browser with audio support.'});return;
    }
    setState({phase:'Connecting'});
    try{
      session.current=startLive(video.current,patch=>setState(s=>({...s,...patch})),message=>{
        session.current=null;
        setState({error:message});
      });
    }catch{setState({error:'Live could not start on this device.'});}
  }
  function sendFrame(){
    const feed=video.current;
    if(!feed.videoWidth||!state.video)return;
    const canvas=document.createElement('canvas');
    const factor=Math.min(1,1400/Math.max(feed.videoWidth,feed.videoHeight));
    canvas.width=Math.round(feed.videoWidth*factor);
    canvas.height=Math.round(feed.videoHeight*factor);
    canvas.getContext('2d').drawImage(feed,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>{
      if(!blob||!video.current||!session.current)return;
      exit();
      onCapture(question||'Explain this image and create an interactive tool if useful.',new File([blob],'live.jpg',{type:'image/jpeg'}));
    },'image/jpeg',0.9);
  }
  function exit(){session.current?.close();onExit();}
  return <dialog className="live-dialog" ref={modal} aria-label="Luminous Live" onCancel={exit}>
    <video muted playsInline autoPlay ref={video} hidden={!state.video}/>
    <div className="live-layer">
      <header><strong><AudioLines size={20}/> Luminous Live</strong>
        <button aria-label="Close Live" onClick={exit}><X size={20}/></button>
      </header>
      {!phase?<section className="live-intro">
        <AudioLines size={50}/>
        <h2>Talk about what you see</h2>
        <p>Live shares your microphone and up to one camera frame per second with Gemini. You can mute or pause either at any time. Current questions may use Google Search.</p>
        <p>Follow-ups stay in this session. Leaving the page ends it.</p>
        {error&&<p role="alert">{error}</p>}
        <button onClick={begin}>{error?'Try again':'Start Live'}</button>
      </section>:<section className="live-console">
        {ready&&!state.video&&<p>{notice||'Camera paused'}</p>}
        <div className="live-caption">
          <strong role="status"><span className="live-bars" data-phase={phase} aria-hidden="true"><i/><i/><i/><i/><i/></span>
            {phase}{muted&&phase!=='Muted'?' · Mic muted':''}</strong>
          {question&&<p>{question}</p>}
          {answer&&<p dir="auto">{answer}</p>}
          {state.sources?.length>0&&<nav aria-label="Search sources">{state.sources.map(({uri,title},i)=>
            <a key={i} target="_blank" rel="noreferrer" href={uri}>{title}</a>)}</nav>}
          {state.suggestion&&<iframe title="Google Search suggestions" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={state.suggestion}/>}
          {ready&&!question&&!answer&&<p>Ask a question about your surroundings.</p>}
        </div>
        {onCapture&&ready&&state.video&&<button onClick={sendFrame}>Send frame and question to chat</button>}
        <footer>
          <button disabled={!ready} aria-pressed={!!muted} onClick={()=>session.current?.toggleMic()}>
            {muted?<MicOff/>:<Mic/>}{muted?'Unmute':'Mute'}
          </button>
          <button className="live-end" onClick={exit}><PhoneOff/>End</button>
          <button disabled={!ready||state.switching} onClick={()=>session.current?.toggleCamera()}>
            {state.video?<Video/>:<VideoOff/>}{state.video?'Pause video':'Resume video'}
          </button>
        </footer>
      </section>}
    </div>
  </dialog>;
}
