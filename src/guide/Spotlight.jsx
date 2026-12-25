import {useEffect,useRef} from 'react';
import {driver} from 'driver.js';
import 'driver.js/dist/driver.css';

export default function Spotlight({id,minimal,gesture,missing}){
  const instance=useRef(null);
  const skip=useRef(null);
  useEffect(()=>{skip.current=missing},[missing]);
  useEffect(()=>{
    const d=driver({animate:!minimal,duration:390,stagePadding:5,stageRadius:24,overlayOpacity:.25,overlayColor:'#070b22',
      allowKeyboardControl:false,allowPageInteraction:true,focus:'none',allowClose:false,scrollIntoView:false,
      allowedElements:()=>[...document.querySelectorAll('.guide-card,.guide-stage header,dialog')],overlayClickBehavior:'none'});
    instance.current=d;
    return ()=>{d.destroy();instance.current=null};
  },[minimal]);
  useEffect(()=>{
    const d=instance.current;
    const stage=document.querySelector('.guide-stage');
    const effects=[];
    const scene=stage.querySelector('.guide-scene');
    function bounds(){
      const box=scene.getBoundingClientRect();
      document.body.style.setProperty('--tour-bounds','inset('+box.top+'px '+(innerWidth-box.right)+'px '+(innerHeight-box.bottom)+'px '+box.left+'px round 26px)');
    }
    let frame,target,timeout,resize;
    const refresh=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(target?.isConnected){bounds();d.refresh()}})};
    const watch=new MutationObserver(()=>{
      if(target&&!target.isConnected){d.destroy();target=null;resize?.disconnect();timeout=setTimeout(()=>skip.current?.(),6000)}
      if(!target)find();
    });
    function find(){
      const el=stage.querySelector('[data-tour="'+(id==='ai-search'?'chat':id)+'"]');
      if(!el||!el.getClientRects().length)return;
      clearTimeout(timeout);
      target=el;bounds();
      d.highlight({element:el});
      resize=new ResizeObserver(refresh);resize.observe(el);resize.observe(stage);resize.observe(scene);
      if(!minimal&&el.animate){
        if(id==='ai-search')effects.push(el.animate([{transform:'scale(1)'},{transform:'scale(1.045)'},{transform:'scale(1)'}],{duration:310,delay:360}));
        const move={swipe:[-60,0],drag:[54,0],pinch:[42,-12]}[gesture]||[0,0];
        for(const direction of gesture==='pinch'?[1,-1]:[1]){
          const point=document.createElement('i');
          point.className='guide-touch';point.ariaHidden='true';
          el.append(point);
          const a=point.animate([{opacity:0,transform:'scale(.6)'},{opacity:.9,offset:.22},{opacity:0,transform:'translate('+move[0]*direction+'px,'+move[1]*direction+'px) scale(1.55)'}],
            {duration:gesture==='hold'?1450:gesture==='double'?410:950,delay:450,iterations:gesture==='double'?2:1});
          effects.push(a);a.onfinish=()=>point.remove();a.oncancel=()=>point.remove();
        }
      }
    }
    watch.observe(scene,{subtree:true,childList:true});
    timeout=setTimeout(()=>{if(!target)skip.current?.()},6000);
    find();
    function visibility(){effects.forEach(a=>{if(a.playState!=='finished')document.hidden?a.pause():a.play()})}
    document.addEventListener('visibilitychange',visibility);
    window.visualViewport?.addEventListener('resize',refresh);
    return ()=>{
      document.body.style.removeProperty('--tour-bounds');
      clearTimeout(timeout);watch.disconnect();resize?.disconnect();cancelAnimationFrame(frame);
      effects.forEach(a=>a.cancel());document.removeEventListener('visibilitychange',visibility);
      window.visualViewport?.removeEventListener('resize',refresh);
    };
  },[id,minimal,gesture]);
  return null;
}
