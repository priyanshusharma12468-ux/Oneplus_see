import {useEffect,useRef} from 'react';

const stack=[];
export function useDialogFocus(open,onClose){
  const ref=useRef(null);
  const dismiss=useRef(onClose);
  useEffect(()=>{dismiss.current=onClose},[onClose]);
  useEffect(()=>{
    const panel=ref.current;
    if(!open||!panel)return;
    const previous=document.activeElement;
    const controls=()=>Array.from(panel.querySelectorAll('button,a[href],input,select,textarea,[tabindex]'))
      .filter(el=>el.tabIndex>=0&&!el.disabled&&el.getClientRects().length);
    stack.push(panel);
    if(!panel.contains(previous))controls()[0]?.focus({preventScroll:true});
    function keydown(e){
      if(stack.at(-1)!==panel||e.defaultPrevented)return;
      if(e.key==='Escape'){e.preventDefault();dismiss.current?.();return}
      if(e.key!=='Tab')return;
      const list=controls();
      const index=list.indexOf(document.activeElement);
      if(index<0||index===(e.shiftKey?0:list.length-1)){
        e.preventDefault();
        list.at(e.shiftKey?-1:0)?.focus();
      }
    }
    window.addEventListener('keydown',keydown);
    return ()=>{
      window.removeEventListener('keydown',keydown);
      const last=stack.at(-1)===panel;
      stack.splice(stack.indexOf(panel),1);
      if(last&&previous?.isConnected)previous.focus({preventScroll:true});
    };
  },[open]);
  return ref;
}
