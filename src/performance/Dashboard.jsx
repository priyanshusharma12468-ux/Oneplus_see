import {useEffect,useState} from 'react';
import {debugMetrics,metrics,quality} from './engine.js';
import {cacheBytes} from './cache.js';

const mb=bytes=>Number.isFinite(bytes)?(bytes/1048576).toFixed(1)+' MB':'—';
export default function Dashboard(){
  const [text,set]=useState('');
  useEffect(()=>{
    const dispose=debugMetrics();
    let bytes,active=true;
    const refresh=()=>{
      if(document.hidden||!active)return;
      set([
        quality().name+' / '+metrics.mode,
        (metrics.fps??'—')+' FPS · '+(metrics.ms?.toFixed(1)??'—')+' ms/frame',
        'React '+(metrics.commit?.toFixed(1)??'—')+' ms · long tasks '+metrics.longTasks,
        'AI '+metrics.ai+' · last '+(metrics.latency??'—')+' ms · requests '+metrics.requests,
        'Workers '+metrics.workers+' · streams '+metrics.streams,
        'Draws '+(metrics.calls??'—')+' · triangles '+(metrics.triangles??'—')+' · textures '+(metrics.textures??'—'),
        'Heap '+mb(performance.memory?.usedJSHeapSize)+' · cache '+mb(bytes)
      ].join('\n'));
    };
    const storage=()=>{if(!document.hidden)cacheBytes().then(value=>{bytes=value;});};
    storage();
    const timer=setInterval(refresh,1000),cacheTimer=setInterval(storage,30000);
    return ()=>{active=false;dispose();clearInterval(timer);clearInterval(cacheTimer);};
  },[]);
  return <output style={{position:'fixed',top:8,left:8,zIndex:99999,pointerEvents:'none',padding:10,background:'#071524eb',color:'#8df5ec',whiteSpace:'pre-wrap',font:'11px monospace',borderRadius:12}}>{text}</output>;
}
