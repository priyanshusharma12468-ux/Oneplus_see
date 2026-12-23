export const profiles={
  auto:{name:'Auto',effects:'Adaptive',battery:'Adaptive',frequency:'Adaptive'},
  saver:{name:'Battery Saver',width:854,height:480,interval:2000,translation:2000,fps:30,dpr:1,effects:'Minimal',battery:'Low',frequency:'Every 2s'},
  balanced:{name:'Balanced',width:1280,height:720,interval:1000,translation:1000,fps:60,dpr:1.5,effects:'Standard',battery:'Moderate',frequency:'Every 1s'},
  high:{name:'Ultra',width:1920,height:1080,interval:500,translation:500,fps:120,dpr:2,effects:'Full',battery:'Higher',frequency:'Every 0.5s'},
};
export const metrics={mode:'idle',streams:0,workers:0,requests:0,ai:0,longTasks:0};
const tiers=['saver','balanced','high'];
let tier=1,automatic=false,preference,slow=0,fast=0,raf,observer;
const listeners=new Set();
export const quality=()=>profiles[tiers[tier]];
export function subscribeQuality(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
function ceiling(){
  const {deviceMemory:ram,hardwareConcurrency:cores,connection:net}=navigator;
  if(net?.saveData || /2g/.test(net?.effectiveType) || ram<=2 || cores<=2)return 0;
  if(net?.effectiveType==='3g'||ram<=4||cores<=4||Math.max(screen.width,screen.height)*devicePixelRatio<1080)return 1;
  return 2;
}
function apply(index){
  const changed=index!==tier;
  tier=index;
  const root=document.documentElement.dataset;
  root.performance=tiers[tier];
  root.renderFps=quality().fps;
  root.renderDpr=quality().dpr;
  root.glanceLevel=!preference.glanceEffectEnabled?'off':tier===0?'soft':tier===2?'ultra':preference.glanceLevel;
  if(changed)listeners.forEach(fn=>fn(quality()));
}
export function configure(prefs){
  preference=prefs;
  automatic=prefs.performance==='auto';
  const index=tiers.indexOf(prefs.performance);
  slow=fast=0;
  apply(automatic?Math.min(1,ceiling()):index<0?1:index);
  if(metrics.mode!=='idle')monitor();
}
export function adapt({ms,busy,max}){
  if(ms>23 || busy || tier>max){slow++;fast=0;}
  else if(ms<18 && tier<max){fast++;slow=0;}
  else {slow=fast=0;}
  if(slow>=3||fast>=8){
    apply(Math.min(2,Math.max(0,tier+(slow>=3?-1:1))));
    slow=fast=0;
  }
}
export const monitoringFrames = () => metrics.debug || (automatic && metrics.mode !== "idle");
function monitor(){
  cancelAnimationFrame(raf);
  if(document.hidden || (!automatic && !metrics.debug) || metrics.mode==='idle'&&!metrics.debug)return;
  let mark=performance.now(),frames=0;
  function frame(now){
    frames++;
    if(now-mark>=1000){
      metrics.ms=(now-mark)/frames;
      metrics.fps=Math.round(1000/metrics.ms);
      if(automatic)adapt({ms:metrics.ms,max:ceiling(),busy:
        (metrics.ai>0&&metrics.latency>3000) || performance.memory?.usedJSHeapSize>performance.memory?.jsHeapSizeLimit*.8 ||
        (metrics.mode==='inside' && metrics.triangles>120000 && metrics.ms>20)});
      frames=0;mark=now;
    }
    raf=requestAnimationFrame(frame);
  }
  raf=requestAnimationFrame(frame);
}
export function activateMode(mode){
  metrics.mode=mode;
  slow=fast=0;
  const visibility=()=>{
    document.documentElement.toggleAttribute('data-paused',document.hidden);
    monitor();
  };
  visibility();
  document.addEventListener('visibilitychange',visibility);
  return ()=>{
    document.removeEventListener('visibilitychange',visibility);
    document.documentElement.removeAttribute('data-paused');
    metrics.mode='idle';
    monitor();
  };
}
export function debugMetrics(){
  metrics.debug=true;
  if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
    observer=new PerformanceObserver(list=>{metrics.longTasks+=list.getEntries().length;});
    observer.observe({type:'longtask',buffered:true});
  }
  monitor();
  return ()=>{metrics.debug=false;observer?.disconnect();monitor();};
}
export function trackWorker(worker){
  metrics.workers++;
  let done=false;
  const stop=worker.terminate.bind(worker);
  worker.terminate=()=>{if(!done){done=true;metrics.workers--;stop();}};
  return worker;
}
