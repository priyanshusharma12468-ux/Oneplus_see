import {apiFetch} from '../services/apiClient.js';
import {currentOwner} from '../utils/identity.js';
import {quality} from '../performance/engine.js';
import {sceneChanged} from './frameGate.js';

const endpoint='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
const stop=stream=>stream?.getTracks().forEach(track=>track.stop());

export function startLive(video,update,fail){
  const owner=currentOwner();
  const controller=new AbortController();
  const audio=new AudioContext();
  const sources=new Set();
  let microphone,camera,processor,socket,interval,timeout,next=0;
  let closed=false,ready=false,muted=false,turnEnded=true,encoding=false;
  let question='',answer='',newTurn=true;
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d');
  const probe=document.createElement('canvas');
  probe.width=24;
  probe.height=16;
  const sample=probe.getContext('2d',{willReadFrequently:true});
  let previous=null,lastSent=0;

  function interrupt(){
    for(const source of sources){source.onended=null;source.stop();}
    sources.clear();
    next=0;
  }
  function close(){
    if(closed)return;
    closed=true;
    previous=null;
    clearTimeout(timeout);
    clearInterval(interval);
    controller.abort();
    processor?.disconnect();
    processor?.port.close();
    stop(microphone);
    stop(camera);
    video.srcObject=null;
    interrupt();
    socket?.close();
    audio.close().catch(()=>{});
  }
  function error(message){
    if(closed)return;
    close();
    fail(message);
  }
  function idle(){update({phase:muted?'Muted':'Listening'});}
  function play(data){
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const pcm=new Int16Array(bytes.buffer);
    const buffer=audio.createBuffer(1,pcm.length,24000);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<pcm.length;i++)samples[i]=pcm[i]/32768;
    const source=audio.createBufferSource();
    source.buffer=buffer;
    source.connect(audio.destination);
    if(!sources.size)update({phase:'Speaking'});
    sources.add(source);
    source.onended=()=>{
      sources.delete(source);
      if(!closed&&!sources.size&&turnEnded)idle();
    };
    next=Math.max(audio.currentTime,next);
    source.start(next);
    next+=buffer.duration;
  }
  function send(input){
    if(ready&&!closed&&!document.hidden&&socket.readyState===1&&socket.bufferedAmount<262144){
      socket.send(JSON.stringify({realtimeInput:input}));
      return true;
    }
    return false;
  }
  async function enableCamera(){
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:960},frameRate:{ideal:15}},audio:false});
      if(closed){stop(stream);return;}
      camera=stream;
      video.srcObject=stream;
      await video.play();
      if(closed||camera!==stream)return;
      stream.getVideoTracks()[0].onended=()=>pauseCamera();
      update({video:true,switching:false,notice:''});
      frame();
    }catch{
      if(closed)return;
      pauseCamera();
      update({notice:'Camera unavailable. Voice still works.'});
    }
  }
  function pauseCamera(){
    previous=null;
    stop(camera);
    camera=null;
    video.srcObject=null;
    update({video:false,switching:false});
  }
  function frame(){
    if(closed)return;
    if(document.hidden||currentOwner()!==owner)return error('Live stopped for privacy.');
    if(!ready||!camera||encoding||video.readyState<2||socket.bufferedAmount>65536)return;
    const stream=camera;
    const saver=quality().battery==='Low'||navigator.connection?.saveData;
    const elapsed=performance.now()-lastSent;
    if(saver&&previous&&elapsed<1900)return;
    let pixels;
    if(sample && import.meta.env.VITE_LIVE_SCENE_GATE!=='false'){
      sample.drawImage(video,0,0,probe.width,probe.height);
      pixels=sample.getImageData(0,0,probe.width,probe.height).data;
      if(!sceneChanged(previous,pixels,elapsed))return;
    }
    const scale=Math.min(1,(saver?480:640)/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.round(video.videoWidth*scale);
    canvas.height=Math.round(video.videoHeight*scale);
    context.drawImage(video,0,0,canvas.width,canvas.height);
    encoding=true;
    canvas.toBlob(blob=>{
      if(!blob||closed||camera!==stream){encoding=false;return;}
      const reader=new FileReader();
      reader.onloadend=()=>{
        encoding=false;
        if(reader.result&&camera===stream&&!closed&&owner===currentOwner()&&
          send({video:{mimeType:'image/jpeg',data:reader.result.split(',')[1]}})){
          previous=pixels;
          lastSent=performance.now();
        }
      };
      reader.readAsDataURL(blob);
    },'image/jpeg',0.72);
  }
  function receive(event){
    if(closed)return;
    const message=JSON.parse(typeof event.data==='string'?event.data:new TextDecoder().decode(event.data));
    if(message.setupComplete){
      clearTimeout(timeout);
      ready=true;
      update({ready:true});
      idle();
      interval=setInterval(frame,1000);
      frame();
      return;
    }
    const content=message.serverContent;
    if(!content)return;
    if(content.interrupted){interrupt();newTurn=true;idle();}
    const input=content.inputTranscription?.text;
    const output=content.outputTranscription?.text;
    if(input||output||content.modelTurn){
      if(newTurn){question=answer='';newTurn=false;update({sources:[],suggestion:''});}
      turnEnded=false;
      if(input)question=(question+input).slice(-420);
      if(output)answer=(answer+output).slice(-1400);
      if(input||output)update({question,answer});
      if(input&&!sources.size)update({phase:'Thinking'});
      for(const part of content.modelTurn?.parts||[]){
        if(part.inlineData?.mimeType?.startsWith('audio/pcm'))play(part.inlineData.data);
      }
    }
    const grounding=content.groundingMetadata;
    if(grounding){
      const sources=(grounding.groundingChunks||[]).map(chunk=>chunk.web)
        .filter(web=>web?.title&&/^https:\/\//i.test(web.uri)).slice(0,5);
      update({sources,suggestion:grounding.searchEntryPoint?.renderedContent||''});
    }
    if(content.turnComplete){
      turnEnded=newTurn=true;
      if(!sources.size)idle();
    }
  }
  async function connect(){
    await audio.resume();
    if(closed)return;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1},video:false});
    if(closed){stop(stream);return;}
    microphone=stream;
    stream.getAudioTracks()[0].onended=()=>error('Microphone disconnected.');
    await audio.audioWorklet.addModule('/live-pcm.js');
    if(closed)return;
    processor=new AudioWorkletNode(audio,'live-pcm');
    audio.createMediaStreamSource(stream).connect(processor);
    processor.connect(audio.destination);
    processor.port.onmessage=({data})=>{
      if(!muted&&ready&&!closed)send({audio:{mimeType:'audio/pcm;rate=16000',data:btoa(String.fromCharCode(...new Uint8Array(data)))}});
    };
    await enableCamera();
    if(closed)return;
    timeout=setTimeout(()=>error('Connection timed out. Please try again.'),20000);
    const {token,model}=await apiFetch('/api/live/token',{method:'POST',signal:controller.signal});
    if(closed)return;
    socket=new WebSocket(endpoint+'?access_token='+encodeURIComponent(token));
    socket.binaryType='arraybuffer';
    socket.onopen=()=>{if(!closed)socket.send(JSON.stringify({setup:{model:'models/'+model}}));};
    socket.onmessage=receive;
    socket.onclose=()=>error(ready?'Live session ended. Start a new session to continue.':'Could not connect to Gemini Live.');
    socket.onerror=()=>error('Live connection lost. Please reconnect.');
  }
  connect().catch(e=>error(e.name==='NotAllowedError'?'Allow microphone access to start Live.':
    e.status===429?'Too many requests. Try again later.':'Could not start Live. Check your microphone and connection.'));
  return {close,toggleMic(){
    muted=!muted;
    microphone.getAudioTracks()[0].enabled=!muted;
    processor.port.postMessage(muted);
    if(muted)send({audioStreamEnd:true});
    update({muted});
    if(!sources.size)idle();
  },toggleCamera(){
    if(camera)pauseCamera();
    else{update({switching:true});enableCamera();}
  }};
}
