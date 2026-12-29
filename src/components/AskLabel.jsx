import {useEffect,useRef} from 'react';
const phrase='Ask Luminous';
export function AskLabel({paused}){
  const ref=useRef(null);
  useEffect(()=>{
    const node=ref.current;
    const button=node.closest("button");
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer,index=0,step=1;
    function tick(){
      clearTimeout(timer);
      if(button===document.activeElement||paused||document.hidden||motion.matches||['Minimal','Reduced'].includes(document.documentElement.dataset.userMotion)){
        node.textContent=phrase;return;
      }
      index+=step;
      node.textContent=phrase.slice(0,index);
      if(index===phrase.length)step=-1;
      if(index===0)step=1;
      timer=setTimeout(tick,index===phrase.length?1500:index===0?320:step===1?105:56);
    }
    button?.addEventListener("focus",tick);button?.addEventListener("blur",tick);
    tick();
    document.addEventListener('visibilitychange',tick);
    motion.addEventListener('change',tick);
    return ()=>{button?.removeEventListener("focus",tick);button?.removeEventListener("blur",tick);clearTimeout(timer);document.removeEventListener('visibilitychange',tick);motion.removeEventListener('change',tick)};
  },[paused]);
  return <span ref={ref} className="luminous-name" aria-hidden="true">{phrase}</span>
}
