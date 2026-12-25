import {useLayoutEffect,useRef,useState} from 'react';
import {currentOwner} from '../utils/identity.js';
import {rememberActivity,resume,usage} from './activity.js';

export function useResume(kind){
  return useState(()=>{
    const row=resume(new URLSearchParams(location.search).get('resume'));
    return row?.data.kind===kind?row:undefined;
  })[0];
}
export function useActivity(kind,data,title,selector,row,ready=true){
  const latest=useRef();
  const [owner]=useState(currentOwner);
  useLayoutEffect(()=>{
    latest.current={...latest.current,data,title};
  });
  useLayoutEffect(()=>{
    if(!ready){latest.current.schedule=null;return;}
    const host=selector?document.querySelector(selector):null;
    let timer;
    const flush=()=>{
      clearTimeout(timer);
      const {data,title}=latest.current;
      if(!data)return;
      const opened=host?[...host.querySelectorAll('details')].flatMap((d,i)=>d.open?[i]:[]).slice(0,40):[];
      rememberActivity(data,title,{opened,scroll:Math.max(0,host?.scrollTop||0)},owner);
    };
    const schedule=()=>{clearTimeout(timer);timer=setTimeout(flush,450)};
    const onHide=()=>{if(document.hidden)flush()};
    const frame=requestAnimationFrame(()=>{
      usage(kind);
      if(host&&row){
        host.querySelectorAll('details').forEach((el,i)=>{el.open=row.opened.includes(i)});
        host.scrollTop=row.scroll;
      }
    });
    host?.addEventListener('scroll',schedule,{passive:true});
    host?.addEventListener('toggle',schedule,true);
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',onHide);
    latest.current.schedule=schedule;
    return ()=>{
      cancelAnimationFrame(frame);
      flush();
      latest.current.schedule=null;
      host?.removeEventListener('scroll',schedule);
      host?.removeEventListener('toggle',schedule,true);
      window.removeEventListener('pagehide',flush);
      document.removeEventListener('visibilitychange',onHide);
    };
  },[selector,owner,kind,row,ready]);
  useLayoutEffect(()=>{latest.current.schedule?.()},[data,title,ready]);
}
