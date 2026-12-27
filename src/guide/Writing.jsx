import {useEffect,useRef} from 'react';

// Sample each word once. During flight only the small overlay canvas is redrawn.
function targets(word,box,font){
  const scratch=document.createElement('canvas');
  scratch.width=Math.ceil(box.width);scratch.height=Math.ceil(box.height);
  const pen=scratch.getContext('2d');
  if(!pen||!scratch.width||!scratch.height)return [];
  pen.font=font;pen.textBaseline='middle';
  pen.fillText(word,0,box.height/2);
  const {width,height}=scratch;
  const alpha=pen.getImageData(0,0,width,height).data;
  const points=[];
  for(let x=0;x<width;x+=2)for(let y=0;y<height;y+=2)
    if(alpha[4*(x+y*width)+3]>70)points.push([x,y]);
  return points.filter((_,i)=>i%Math.ceil(points.length/54)===0);
}

export function Writing({title,caption}){
  const ref=useRef(null);
  useEffect(()=>{
    const root=ref.current,canvas=root.querySelector('canvas');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const {userMotion,performance}=document.documentElement.dataset;
    if(reduced.matches||['Minimal','Reduced'].includes(userMotion)||performance==='saver'||!root.animate)return;
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const rect=root.getBoundingClientRect(),w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const scale=w/rect.width;
    const ratio=Math.min(devicePixelRatio,2);
    canvas.width=w*ratio;canvas.height=h*ratio;ctx.scale(ratio,ratio);
    const words=[...root.querySelectorAll('span')];
    const flights=[],animations=[];
    const delay=Math.min(105,1150/words.length);
    words.forEach((el,i)=>{
      const box=el.getBoundingClientRect(),style=getComputedStyle(el);
      const points=targets(el.textContent,{width:box.width*scale,height:box.height*scale},style.fontWeight+' '+style.fontSize+' '+style.fontFamily);
      const start=i*delay;
      points.forEach(([x,y],j)=>flights.push({
        x:x+(box.left-rect.left)*scale,y:y+(box.top-rect.top)*scale,
        sx:w*(.42+Math.random()*.14),sy:h-12-Math.random()*18,
        t:start+j/points.length*135,d:380+Math.random()*140
      }));
      animations.push(el.animate([{opacity:0,filter:'blur(4px)'},{opacity:1,filter:'blur(0)'}],
        {delay:start+440,duration:220,fill:'backwards'}));
    });
    const dots=Array.from({length:160},()=>Math.random());
    let frame,first;
    const end=delay*(words.length-1)+700;
    function paint(now){
      first??=now;
      const t=now-first;
      ctx.clearRect(0,0,w,h);
      if(t>end)return;
      ctx.fillStyle='#ffdfc8';
      const level=Math.min(1,t/130,(end-t)/400);
      for(let i=0;i<dots.length;i++){
        const x=i%32-16,y=Math.floor(i/32);
        if(y>4*level*Math.exp(-Math.pow(Math.abs(x-2*Math.sin(t/260))/7,1.5)))continue;
        ctx.globalAlpha=.6*level*dots[i];
        const size=dots[i]>.75?2.6:1;
        ctx.fillRect(w/2+x*5,h-6-y*5,size,size);
      }
      for(const p of flights){
        const f=(t-p.t)/p.d;
        if(f<0||f>=1.22)continue;
        const a=Math.max(0,1-f),x=p.x+(p.sx-p.x)*a,y=p.y+(p.sy-p.y)*a*a-24*a*(1-a);
        ctx.globalAlpha=Math.min(.88,f*5,(1.22-f)*4);
        ctx.fillRect(x,y,1.45,1.45);
        if(a>0){ctx.globalAlpha*=.33;ctx.fillRect(x+(p.sx-p.x)*.018,y+(p.sy-p.y)*a*.036,1,1)}
      }
      frame=requestAnimationFrame(paint);
    }
    frame=requestAnimationFrame(paint);
    function stop(){
      cancelAnimationFrame(frame);ctx.clearRect(0,0,w,h);
      animations.forEach(a=>a.cancel());
    }
    document.addEventListener('visibilitychange',stop);
    window.addEventListener('resize',stop);
    reduced.addEventListener('change',stop);
    return ()=>{stop();document.removeEventListener('visibilitychange',stop);window.removeEventListener('resize',stop);reduced.removeEventListener('change',stop)};
  },[title,caption]);
  function words(text){return text.split(' ').map((word,i,list)=><span key={i}>{word}{i<list.length-1?' ':''}</span>)}
  return <div className="guide-words" ref={ref}>
    <h2>{words(title)}</h2><p>{words(caption)}</p><canvas aria-hidden="true"/>
  </div>;
}
