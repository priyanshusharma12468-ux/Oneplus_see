// SpeechRecognition doesn't expose its stream. Never trigger a new permission
// prompt for decorative effects, and never keep the meter after dictation ends.
export function listenForAmplitude(control) {
  let stopped=false, stream, audio, frame;
  function stop() {
    stopped=true;
    cancelAnimationFrame(frame);
    control.current.amplitude=0;
    stream?.getTracks().forEach(track=>track.stop());
    audio?.close().catch(()=>{});
  }
  async function connect() {
    const permission=await navigator.permissions?.query({name:'microphone'});
    if (stopped || permission?.state!=='granted' || !globalThis.AudioContext) return;
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if (stopped) return stop();
    audio=new AudioContext();
    const analyser=audio.createAnalyser();
    analyser.fftSize=256;
    audio.createMediaStreamSource(stream).connect(analyser);
    const data=new Uint8Array(256);
    function sample(){
      analyser.getByteTimeDomainData(data);
      let energy=0;
      for(const byte of data) energy+=(byte-128)**2;
      control.current.amplitude=Math.min(1,Math.sqrt(energy/data.length)/24);
      frame=requestAnimationFrame(sample);
    }
    sample();
  }
  connect().catch(stop);
  return stop;
}
