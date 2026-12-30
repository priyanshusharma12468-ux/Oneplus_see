import {Selection} from '../components/Selection.jsx';
import {lazy,Suspense,useMemo,useState,useDeferredValue} from 'react';
import {fmt} from './compute.js';
const Chart=lazy(()=>import('../learning/Chart.jsx'));
function Trace({points,step,tool}){
  const xs=points.map(r=>r[0]),ys=points.map(r=>r[1]);
  const min=Math.min(0,...ys),max=Math.max(0,...ys);
  const xy=points.map(([x,y])=>[12+276*(x-xs[0])/(xs.at(-1)-xs[0]||1),134-120*(y-min)/(max-min||1)]);
  const i=Math.min(step,xy.length-1);
  const labels={projectile:'Distance (m) · Height (m)',pendulum:'Time (s) · Angle (°)',circuit:'Voltage (V) · Current (A)',experiment:'Trial · Success fraction',sampling:'Draw · Running mean'};
  return <figure><svg viewBox="0 0 300 150" role="img" aria-label={labels[tool]}>
    {[14,44,74,104,134].map(y=><path key={y} d={'M12 '+y+'h276'} stroke="currentColor" opacity=".12"/>)}
    <polyline points={xy.join(' ')} fill="none" stroke="currentColor" opacity=".3" strokeDasharray="4 3"/>
    <polyline points={xy.slice(0,i+1).join(' ')} stroke="var(--tool)" strokeWidth="3" fill="none"/>
    <circle cx={xy[i][0]} cy={xy[i][1]} r="5" fill="var(--tool)"/>
  </svg><figcaption>{labels[tool]}<br/>{fmt(xs[i])} · {fmt(ys[i])}</figcaption></figure>;
}
export function MapView({nodes,chart}){
  const [selected,select]=useState(0);
  return <div className="gi-map">{nodes.map((n,i)=><button key={i} aria-pressed={selected===i} onClick={()=>select(i)}>{i+1} · {n}</button>)}
    <p>{chart==='network'?nodes[0]+' ↔ '+(nodes[selected]||nodes[0]):nodes.slice(Math.max(0,selected-1),selected+2).join(' → ')}</p></div>;
}
export default function Plot({plan,values,output,step,changeChart}){
  const {tool,chart,title}=plan;
  const {points,steps,schedule}=output;
  const expression=useDeferredValue(values.expression);
  const graph=tool==='graph';
  const trace=['projectile','pendulum','circuit','experiment','sampling'].includes(tool);
  const types=['bar','line','area','histogram','heatmap'];
  if(points.every(p=>p[1]>=0)&&points.some(p=>p[1]>0))types.push('pie');
  if(points.every(p=>Number.isFinite(+p[0])))types.push('scatter');
  if(points.length>=3&&points.length<=12&&points.every(p=>p[1]>=0&&p[1]<=100))types.push('radar');
  if(schedule.length)types.push('gantt');
  if(tool==='plan')types.push('timeline');
  const type=types.includes(chart)?chart:'bar';
  const visual=useMemo(()=>graph?{kind:'function',functions:[expression],title}:
    {kind:'chart',title:values.metric||title,type,local:true,labels:points.map(p=>String(p[0])),series:[{name:title,values:points.map(p=>p[1])}]},
    [points,graph,title,expression,values.metric,type]);
  if(!graph&&!points.length)return <small>Add values to view the chart.</small>;
  if(trace&&steps.length&&['line','area'].includes(chart))return <Trace {...{points,step,tool}}/>;
  return <>
    {!graph&&<div className="choice-field">Chart style<Selection label={'Chart style'} value={type} onChange={nextValue=>changeChart(nextValue)}
      options={types}/></div>}
    {type==='gantt'&&!graph?schedule.map((s,i)=><div key={i}>{s.name} · {fmt(s.start)} – {fmt(s.end)}
      <div className="gi-track"><i style={{width:(s.end-s.start)/schedule.at(-1).end*100+'%',marginLeft:s.start/schedule.at(-1).end*100+'%'}}/></div>
    </div>):type==='timeline'&&!graph?<ol>{points.map(([x,y],i)=><li key={i}>{x} · {y} min</li>)}</ol>:
      type==='heatmap'&&!graph?<div className="gi-grid">{points.map(([x,y],i)=><div key={i} style={{background:'rgba(88,126,238,'+0.45*Math.abs(y)/(Math.max(...points.map(p=>Math.abs(p[1])))||1)+')'}}>{x} · {fmt(y)}</div>)}</div>:
      <Suspense fallback={<small>Preparing chart…</small>}><Chart key={graph?expression:type} visual={visual}/></Suspense>}
    {!graph&&<details><summary>Chart values</summary>{points.map(([x,y],i)=><div key={i}>{x} · {fmt(y)}</div>)}</details>}
  </>;
}
