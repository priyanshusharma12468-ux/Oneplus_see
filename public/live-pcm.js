// Downsample microphone input to mono PCM16 in 64 ms packets off the UI thread.
class LivePCM extends AudioWorkletProcessor {
  constructor(){
    super();
    this.reset();
    this.port.onmessage=({data})=>{this.muted=data;this.reset();};
  }
  reset(){
    this.chunk=new Int16Array(1024);
    this.index=this.phase=this.sum=this.count=0;
  }
  process(inputs){
    const samples=inputs[0]?.[0];
    if(!samples||this.muted)return true;
    for(const sample of samples){
      this.sum+=sample;
      this.count++;
      this.phase+=16000;
      if(this.phase<sampleRate)continue;
      this.phase-=sampleRate;
      this.chunk[this.index++]=Math.round(32767*Math.max(-1,Math.min(1,this.sum/this.count)));
      this.sum=this.count=0;
      if(this.index===this.chunk.length){
        this.port.postMessage(this.chunk.buffer,[this.chunk.buffer]);
        this.chunk=new Int16Array(1024);
        this.index=0;
      }
    }
    return true;
  }
}
registerProcessor('live-pcm',LivePCM);
