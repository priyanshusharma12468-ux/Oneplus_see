import {useLayoutEffect,useRef} from 'react';
import {Link} from 'react-router-dom';
import {triggerHaptic} from '../utils/feedback.js';

const wrap=n=>((n+7)%5)-2;
const motionOff=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||
  document.documentElement.matches('[data-user-motion=Reduced],[data-user-motion=Minimal],[data-performance=saver]');

// Only the five artwork layers move. Dragging never updates React state.
export function LessonDeck({cards,index,choose}){
  const deck=useRef(null),drag=useRef(null),previous=useRef(index),ignoreClick=useRef(false);
  function draw(position,tracking=false){
    const reduced=motionOff();
    const stage=deck.current;
    stage.classList.toggle('tracking',tracking);
    for(const [i,el] of [...stage.children].entries()){
      const d=wrap(i-position),a=Math.min(1,Math.abs(d));
      const hidden=Math.abs(d)>1.6;
      const front=Math.abs(d)<.5;
      // Reset the invisible far card when it wraps around the back.
      const wrapped=Math.abs(d-Number(el.dataset.distance))>2.5;
      el.dataset.distance=d;
      el.style.transitionDuration=wrapped?'0s':'';
      el.style.pointerEvents=reduced&&!front?'none':'';
      el.style.transform=reduced?'none':
        `perspective(900px) translateX(${d*65}%) scale(${1-.17*a}) rotateY(${-22*d}deg)`;
      el.style.opacity=reduced?Number(front):hidden?0:a<.5?1-.3*a:1.05-.4*a;
      el.style.zIndex=front?2:1;
    }
  }
  useLayoutEffect(()=>{
    drag.current=null;
    draw(index);
    if(previous.current!==index)triggerHaptic('tap');
    previous.current=index;
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const refresh=()=>draw(index);
    media.addEventListener('change',refresh);
    return ()=>media.removeEventListener('change',refresh);
  },[index]);

  function start(e){
    if(!e.isPrimary||e.button!==0)return;
    ignoreClick.current=false;
    const current=deck.current.children[index];
    const stride=current.offsetWidth*.65;
    const matrix=getComputedStyle(current).transform;
    const offset=matrix==='none'?0:new DOMMatrix(matrix).m41/stride;
    drag.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,stride,offset,time:e.timeStamp};
  }
  function move(e){
    const g=drag.current;
    if(!g||g.pointer!==e.pointerId)return;
    const dx=g.x-e.clientX;
    if(!g.active){
      if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(e.clientY-g.y))return;
      g.active=true;
      ignoreClick.current=true;
      deck.current.setPointerCapture(e.pointerId);
    }
    if(!motionOff())draw(index+Math.max(-1,Math.min(1,dx/g.stride-g.offset)),true);
  }
  function release(e){
    const g=drag.current;
    if(!g||g.pointer!==e.pointerId)return;
    drag.current=null;
    if(!g.active)return;
    const dx=g.x-e.clientX;
    const threshold=e.timeStamp-g.time<240?20:g.stride*.33;
    if(e.type==='pointerup'&&Math.abs(dx)>threshold)choose((index+Math.sign(dx)+5)%5);
    else draw(index);
  }
  return <div className="lesson-deck" ref={deck} role="group" aria-label="Guide lessons"
    onPointerDown={start} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    onLostPointerCapture={release} onDragStart={e=>e.preventDefault()}
    onClickCapture={e=>{if(ignoreClick.current&&e.detail){e.preventDefault();e.stopPropagation()}}}>
    {cards.map(([id,name,Icon,color],i)=>{
      const active=index===i,far=Math.abs(wrap(i-index))>1;
      return <Link key={id} className={'journey-art art-'+id} draggable={false}
        aria-current={active?"step":undefined} aria-label={(active?'Try ':'Show ')+name+', '+(i+1)+' of 5'} aria-hidden={far} tabIndex={far?-1:0}
        replace state={active?{lesson:id}:null} to={'/guide/'+(active?id:'core')+'/'+id}
        onClick={e=>{if(!active){e.preventDefault();choose(i)}}} style={{'--hue':color}}>
        <i/><Icon/>
      </Link>;
    })}
  </div>;
}
