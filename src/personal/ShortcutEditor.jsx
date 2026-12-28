import {play} from '../performance/animation.js';
import {useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,ArrowRight,Bookmark,Box,Calculator,Camera,EllipsisVertical,GraduationCap,Heart,History,Languages,Layers,MonitorSmartphone,Orbit,ShoppingBag,Sparkles,Square,Star,Trash2,X} from 'lucide-react';
import {defaults,shortcuts} from '../../shared/personal.js';
import './shortcuts.css';

const glyphs={chat:Sparkles,camera:Camera,shopping:ShoppingBag,history:History,compare:MonitorSmartphone,
  translate:Languages,inside:Box,tools:Layers,saved:Bookmark,emi:Calculator,cgpa:GraduationCap,pendulum:Orbit,liked:Heart,collections:Star};
const colors={compare:'blue',translate:'purple',tools:'blue',saved:'violet',emi:'green',cgpa:'blue',pendulum:'violet'};
const names={chat:'AI Search',tools:'Saved Tools',emi:'EMI Calculator',cgpa:'CGPA Calculator'};
const label=id=>names[id]||shortcuts[id][0];

export function Editor({ids,close,save,demo}){
  const [list,set]=useState(ids);
  const [active,select]=useState(null);
  const dialog=useRef(null),drag=useRef(null),suppress=useRef(false);
  const position=list.indexOf(active);
  const available=Object.keys(shortcuts).filter(id=>!list.includes(id));
  useLayoutEffect(()=>{
    const sheet=dialog.current;
    sheet.showModal();
    return ()=>sheet.close();
  },[]);
  const before=useRef(null);
  function positions(){
    return Array.from(dialog.current.querySelectorAll('.shortcut-current button'),el=>[el,el.getBoundingClientRect()]);
  }
  useLayoutEffect(()=>{
    if(!before.current)return;
    const after=new Map(positions());
    for(const [el,old] of before.current){
      const now=after.get(el);
      if(now)play(el,[{translate:(old.left-now.left)+'px '+(old.top-now.top)+'px'},{translate:'0px 0px'}],{duration:190});
    }
    before.current=null;
  },[list]);
  function move(from,to){
    if(from===to||from<0||to<0||to>=list.length)return;
    before.current=positions();
    const next=list.slice();
    next.splice(to,0,...next.splice(from,1));
    set(next);
  }
  function start(e,index){
    if(!e.isPrimary||e.button!==0)return;
    suppress.current=false;
    const tile=e.currentTarget;
    tile.setPointerCapture(e.pointerId);
    drag.current={index,x:e.clientX,y:e.clientY,tiles:[...tile.parentElement.children].map(node=>({node,rect:node.getBoundingClientRect()}))};
  }
  function track(e){
    const d=drag.current;
    if(!d||!e.isPrimary)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!suppress.current&&Math.hypot(dx,dy)<6)return;
    suppress.current=true;
    const tile=e.currentTarget;
    tile.style.transform='translate('+dx+'px,'+dy+'px) scale(1.05)';
    tile.classList.add('moving');
    const target=d.tiles.find(({rect:r})=>e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom);
    if(d.target!==target){
      d.target?.node.classList.remove('drop');
      d.target=target;
      target?.node.classList.add('drop');
    }
  }
  function finish(e){
    const d=drag.current;
    if(!d||!e.isPrimary)return;
    drag.current=null;
    e.currentTarget.style.transform='';
    e.currentTarget.classList.remove('moving');
    d.target?.node.classList.remove('drop');
    if(e.type==='pointerup'&&d.target)move(d.index,d.tiles.indexOf(d.target));
  }
  return createPortal(<dialog ref={dialog} className="shortcut-sheet" aria-labelledby="shortcut-title" onCancel={close}>
    <div className="shortcut-grip"/>
    <div className="shortcut-head">
      <div><h2 id="shortcut-title">Edit Shortcuts</h2><p>{demo?'Sample only · drag or tap a shortcut.':'Choose and reorder your quick actions.'}</p></div>
      <button aria-label="Close without saving" onClick={close}><X/></button>
    </div>
    <div className="shortcut-scroll">
      <div className="shortcut-caption"><h3 aria-live="polite">Your Shortcuts ({list.length})</h3>
        <button onClick={()=>{set(defaults);select(null)}}>Reset</button></div>
      <div className="shortcut-current">
        {list.map((id,i)=>{
          const Icon=glyphs[id];
          return <button key={id} data-shade={colors[id]||shortcuts[id][2]} aria-expanded={active===id}
            title={'Drag to reorder or tap to manage '+label(id)}
            onPointerDown={e=>start(e,i)} onPointerMove={track} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
            onClick={e=>{if(!e.detail||!suppress.current)select(active===id?null:id);suppress.current=false}}>
            <span><Icon/></span><EllipsisVertical aria-hidden="true"/>{label(id)}
          </button>;
        })}
      </div>
      {position>=0&&<div className="shortcut-manage">
        <button disabled={!position} aria-label={'Move '+label(active)+' up'} onClick={()=>move(position,position-1)}><ArrowLeft/>Earlier</button>
        <button disabled={position===list.length-1} aria-label={'Move '+label(active)+' down'} onClick={()=>move(position,position+1)}>Later<ArrowRight/></button>
        <button disabled={list.length===1} onClick={()=>{set(list.filter(id=>id!==active));select(null)}}><Trash2/>Remove</button>
      </div>}
      {!!available.length&&<><h3 className="shortcut-more">Add More <span>(Tap to include)</span></h3>
        <div className="shortcut-options">{available.map(id=>{
          const Icon=glyphs[id];
          return <button key={id} data-shade={colors[id]||shortcuts[id][2]} aria-label={'Add '+label(id)} onClick={()=>{set([...list,id]);select(null)}}>
            <Icon/>{label(id)}<Square aria-hidden="true"/>
          </button>;
        })}</div></>}
    </div>
    <button className="shortcut-save" onClick={()=>save(list)}>{demo?'Preview order':'Save Changes'}</button>
  </dialog>,document.body);
}
