import {useEffect,useRef,useState} from 'react';
let loading;
function playerAPI(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!loading)loading=new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src='https://www.youtube.com/iframe_api';
    tag.async=true;
    const prior=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=()=>{resolve(window.YT);prior?.();};
    tag.onerror=()=>{loading=null;reject(Error('Player unavailable'));};
    document.head.append(tag);
  });
  return loading;
}
export default function Player({video}){
  const root=useRef(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const container=root.current;
    let player,disposed=false;
    const timer=setTimeout(()=>setError(true),15000);
    playerAPI().then(YT=>{
      if(disposed)return;
      const node=document.createElement('div');
      container.append(node);
      player=new YT.Player(node,{width:'100%',height:210,host:'https://www.youtube-nocookie.com',
        videoId:video.id,playerVars:{autoplay:0,playsinline:1,origin:location.origin},
        events:{onError:()=>setError(true),onReady:()=>clearTimeout(timer)}});
    }).catch(()=>{if(!disposed)setError(true);});
    return ()=>{disposed=true;clearTimeout(timer);player?.destroy();container.replaceChildren();};
  },[video.id]);
  return <><div ref={root} hidden={error}/>{error&&<p>Playback unavailable. Try the YouTube link below.</p>}</>;
}
