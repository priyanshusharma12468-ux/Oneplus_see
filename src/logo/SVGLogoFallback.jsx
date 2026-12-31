import { useId } from 'react';
import { states } from './AIStateController.js';

function outline(shape, phase) {
  const [round,fold,loop,wave]=shape;
  const points=Array.from({length:32},(_,i)=>{
    const a=i*Math.PI/16;
    const r=20-6*Math.cos(4*a)*(1-round)+2*Math.sin(3*a+phase)*(wave+fold+.16);
    const x=32+Math.cos(a)*(r*(1-loop)+23*loop);
    const y=32+(Math.sin(a)*r+wave*4*Math.cos(2*a+phase))*(1-loop)+loop*13*Math.sin(a*2);
    return [x,y];
  });
  const mid=(i)=>points[i].map((v,j)=>((v+points[(i+1)%32][j])/2).toFixed(2)).join(' ');
  return 'M'+mid(31)+points.map(([x,y],i)=>'Q'+x.toFixed(2)+' '+y.toFixed(2)+' '+mid(i)).join('')+'Z';
}
const shapes={};
function pathFor(state) {
  if (shapes[state]) return shapes[state];
  const shape=states[state][1];
  const paths=[0,1.57,3.14,4.71,0].map(phase=>outline(shape,phase));
  shapes[state]={d:paths[0],values:paths.join(';')};
  return shapes[state];
}

export function SVGLogoFallback({state,animate}) {
  const id=useId();
  const {d,values}=pathFor(state);
  const colors=state==='error'?['#ffb22c','#fa5843','#ff9548']:['#1fe5f8','#2480ff','#9445fc','#fa46b7','#ff7763','#ffa923','#08cf98'];
  return <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none">
    <defs><linearGradient id={id} x1="0" y1=".2" x2="1" y2=".8">
      {colors.map((color,i)=><stop key={color} offset={i/(colors.length-1)} stopColor={color}/>)}
      {animate && <animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur={state==='idle'?'14s':'5s'} repeatCount="indefinite"/>}
    </linearGradient></defs>
    <path d={d} stroke={'url(#'+id+')'} strokeWidth="5.6" strokeLinejoin="round">
      {animate && <animate key={state} attributeName="d" values={values} calcMode="spline" keyTimes="0;0.25;0.5;0.75;1" keySplines=".33 .25 .67 .75;.33 .25 .67 .75;.33 .25 .67 .75;.33 .25 .67 .75" dur={state==='idle'?'7s':'2.6s'} repeatCount="indefinite"/>}
    </path>
  </svg>;
}
