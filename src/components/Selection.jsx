import {useCallback, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Camera, Check, ChevronDown, Gauge, History, House, LayoutGrid, Leaf, Library, Search, ShoppingBag, Sparkles, WandSparkles, X, Zap} from 'lucide-react';
import {Presence} from './Motion.jsx';
import {reveal} from '../performance/animation.js';
import '../styles/selection.css';

const swatches = {
  Spectrum:'linear-gradient(135deg,#7061ed,#dd518d,#ffc34a)', Aurora:'#6641c9',
  Ocean:'#005bbb', Emerald:'#006d51', Sunset:'#2b4969', Rose:'#b0205e', Monochrome:'#242731'
};
const landingIcons = {Home:House, Library, Tools:LayoutGrid, Camera, 'AI Search':Sparkles, 'Smart Buying':ShoppingBag, 'Last used':History};
const profileIcons = {auto:WandSparkles, saver:Leaf, balanced:Gauge, high:Zap};

function move(event, root, choose=false) {
  if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  const buttons = [...root.querySelectorAll('[data-pick]:not(:disabled)')];
  if (!buttons.length) return;
  event.preventDefault();
  event.stopPropagation();
  const index = buttons.indexOf(event.target);
  const backwards = ['ArrowLeft','ArrowUp'].includes(event.key);
  const next = event.key==='Home' ? 0 : event.key==='End' ? buttons.length-1 :
    (index + (backwards ? -1 : 1) + buttons.length) % buttons.length;
  buttons[next].focus();
  if (choose) buttons[next].click();
}

function Sheet({label, searchable, close, children}) {
  const ref = useRef(null);
  const [query,setQuery] = useState('');
  const [closing,dismiss] = useState(false);
  useLayoutEffect(()=>{
    const dialog = ref.current;
    const previous = document.activeElement;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open','');
    const current = dialog.querySelector('[aria-pressed=true]');
    current?.scrollIntoView({block:'nearest'});
    const resize=()=>{
      const viewport=window.visualViewport;
      if(viewport) dialog.style.setProperty('--pick-height',viewport.height+'px');
    };
    resize();
    window.visualViewport?.addEventListener('resize',resize);
    const input=dialog.querySelector('input');
    const autoSearch=input && matchMedia('(pointer:fine)').matches;
    (autoSearch ? input : current || dialog.querySelector('button')).focus({preventScroll:true});
    const animation = reveal(dialog.firstElementChild,'sheet');
    return ()=>{
      animation?.cancel();
      window.visualViewport?.removeEventListener('resize',resize);
      dialog.close?.();
      if(previous?.isConnected) previous.focus({preventScroll:true});
    };
  },[]);
  useLayoutEffect(()=>{
    if(!closing)return;
    const animation=reveal(ref.current.firstElementChild,'menu',true);
    if(!animation){close();return;}
    animation.onfinish=close;
    animation.oncancel=close;
    return ()=>{animation.onfinish=animation.oncancel=null;animation.cancel();};
  },[closing,close]);
  function keydown(e){
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();dismiss(true);}
    if(e.key==='Tab'){
      const nodes=[...ref.current.querySelectorAll('button:enabled,input')];
      if(e.shiftKey && e.target===nodes[0]){e.preventDefault();nodes.at(-1).focus();}
      else if(!e.shiftKey && e.target===nodes.at(-1)){e.preventDefault();nodes[0].focus();}
    }
    if(e.target.tagName==='INPUT' && !e.nativeEvent.isComposing && ['ArrowDown','Enter'].includes(e.key)){
      e.preventDefault();
      const first=ref.current.querySelector('[data-pick]:enabled');
      if(e.key==='Enter')first?.click();
      else first?.focus();
    }
  }
  return createPortal(<dialog className="pick-sheet" ref={ref} aria-label={label} aria-modal="true"
    onCancel={e=>{e.preventDefault();e.stopPropagation();dismiss(true);}} onKeyDown={keydown}
    onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()}
    onClick={e=>{e.stopPropagation();if(e.target===ref.current)dismiss(true);}}>
    <div className="pick-panel" inert={closing}>
      <header><strong>{label}</strong><button type="button" aria-label="Close selection" onClick={()=>dismiss(true)}><X size={19}/></button></header>
      {searchable && <div className="pick-search"><Search size={17}/><input type="search" aria-label={'Search '+label}
        placeholder="Search options" value={query} onChange={e=>setQuery(e.target.value)}/></div>}
      {children(query,()=>dismiss(true))}
    </div>
  </dialog>, document.body);
}

// A value follows the same string contract as a browser form control.
export function Selection({label,options,value,onChange,variant,disabled=false,className=''}) {
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const [expanded,setExpanded] = useState(false);
  const items = options.map(option=>{
    const item = typeof option==='object' ? option : {value:option,label:String(option)};
    return {...item,value:String(item.value),label:String(item.label)};
  });
  const current = items.find(o=>o.value===String(value));
  const short = items.length>=2 && items.length<=3 && items.every(o=>o.label.length<=12);
  const mode = variant || (short?'segments':items.length>7?'search':'inline');
  const sheet = mode==='search'||mode==='sheet';
  const fixed = !sheet && mode!=='inline';
  const open = expanded && !disabled && !fixed;
  useLayoutEffect(()=>{
    if (!open || sheet) return;
    const box=root.current;
    const outside=e=>{if(!box.contains(e.target))setExpanded(false);};
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside,true);
    const active = box.querySelector('[aria-pressed=true]:enabled') || box.querySelector('[data-pick]:enabled');
    active?.focus({preventScroll:true});
    active?.scrollIntoView({block:'nearest'});
    return ()=>{
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside,true);
    };
  },[open,sheet]);
  const close=useCallback(()=>{
    setExpanded(false);
    trigger.current?.focus({preventScroll:true});
  },[]);
  function list(query='',dismiss=close){
    const term=query.trim().toLowerCase();
    const visible=term?items.filter(o=>(o.label+' '+o.value+' '+(o.keywords||'')).toLowerCase().includes(term)):items;
    const first=current&&!current.disabled?current:items.find(o=>!o.disabled);
    return <div role="group" aria-label={label} className={'pick-options pick-options-'+mode}
      onKeyDown={e=>move(e,e.currentTarget,fixed)}>
      {visible.map((item,i)=>{
        const selected=item===current;
        const Icon=mode==='landing'?landingIcons[item.value]:mode==='profiles'?profileIcons[item.value]:null;
        return <button type="button" key={item.value+'-'+i} disabled={disabled||item.disabled}
          data-pick="" aria-pressed={selected} tabIndex={fixed&&item!==first?-1:0}
          onClick={()=>{
            if(!fixed)dismiss();
            if(!selected)onChange(item.value);
          }}>
          {mode==='swatches'&&<span className="pick-dot" style={{background:swatches[item.value]}}/>}
          {mode==='theme'&&<img alt="" src={`/settings/${item.value}.png`}/>}
          {Icon&&<Icon size={22} aria-hidden="true"/>}
          <span>{item.label}</span>
          {item.hint&&<small>{item.hint}</small>}
          {selected&&<Check aria-hidden="true" className="pick-check" size={16}/>}
        </button>;
      })}
      {!visible.length&&<p role="status">No matching options</p>}
    </div>;
  }
  if(fixed)return <div className={'pick-root '+className}>{list()}</div>;
  return <div ref={root} className={'pick-root '+className} onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}
  }}>
    <button ref={trigger} type="button" className="pick-trigger" aria-expanded={open}
      aria-label={label+': '+(current?.label||'Choose')} aria-haspopup={sheet?'dialog':undefined}
      aria-controls={open&&!sheet?id:undefined} disabled={disabled||!items.length}
      onKeyDown={e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopPropagation();setExpanded(true);}}}
      onClick={()=>setExpanded(!open)}>
      <span>{current?.label || 'Choose'}</span><ChevronDown size={15} aria-hidden="true"/>
    </button>
    {sheet ? open&&<Sheet label={label} searchable={mode==='search'} close={close}>{list}</Sheet> :
      <Presence id={id} show={open} effect="menu">{()=>list()}</Presence>}
  </div>;
}
