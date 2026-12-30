import {Selection} from '../components/Selection.jsx';
import {readMind,updateMind} from '../services/intelligence.js';
import {currentOwner} from '../utils/identity.js';
import {useEffect,useRef,useState} from 'react';
import * as charts from 'echarts/core';
import {LineChart,BarChart,PieChart,ScatterChart,BoxplotChart,RadarChart,GraphChart} from 'echarts/charts';
import {LegendComponent,GridComponent,TooltipComponent,DataZoomComponent,RadarComponent} from 'echarts/components';
import {SVGRenderer} from 'echarts/renderers';
import {calculate} from './calculate.js';
charts.use([LineChart,BarChart,PieChart,ScatterChart,BoxplotChart,RadarChart,GraphChart,LegendComponent,GridComponent,TooltipComponent,DataZoomComponent,RadarComponent,SVGRenderer]);
function options(v){
  if(v.kind==='diagram')return {series:[{type:'graph',layout:'circular',symbolSize:12,
    label:{show:true,position:'bottom',width:90,overflow:'break'},roam:true,edgeSymbol:['none','arrow'],
    data:v.nodes.map((name,i)=>({id:String(i),name})),links:v.edges.map(([source,target])=>({source,target}))}]};
  const {type,labels,series}=v;
  if(type==='pie'||type==='doughnut')return {series:[{type:'pie',radius:type==='pie'?'51%':['30%','55%'],data:labels.map((name,i)=>({name,value:series[0].values[i]}))}]};
  if(type==='radar')return {radar:{radius:'52%',indicator:labels.map(name=>({name,max:100}))},series:[{type,data:series.map(s=>({name:s.name,value:s.values}))}]};
  let ticks=labels;
  let plots=series.map(({name,values})=>({name,type:type==='area'?'line':type,areaStyle:type==='area'?{}:undefined,
    data:type==='scatter'?values.map((y,i)=>[+labels[i],y]):values}));
  if(type==='boxplot'){
    ticks=series.map(s=>s.name);
    plots=[{type,data:series.map(s=>{
      const sorted=[...s.values].sort((a,b)=>a-b);
      return [0,.25,.5,.75,1].map(p=>sorted[Math.round(p*(sorted.length-1))]);
    })}];
  }
  if(type==='histogram'){
    const all=series.flatMap(s=>s.values);
    const min=Math.min(...all),span=Math.max(...all)-min;
    const bins=span?Math.ceil(Math.sqrt(all.length)):1,width=span/bins||1;
    ticks=Array.from({length:bins},(_,i)=>Number((min+i*width).toPrecision(5)));
    plots=series.map(s=>{
      const data=Array(bins).fill(0);
      s.values.forEach(n=>data[Math.min(bins-1,Math.floor((n-min)/width))]++);
      return {name:s.name,type:'bar',data,barCategoryGap:0};
    });
  }
  return {xAxis:type==='scatter'?{type:'value'}:{type:'category',data:ticks},yAxis:{type:'value'},series:plots};
}
export default function Chart({visual:v,stateKey}){
  const ref=useRef(null);
  const instance=useRef(null);
  const [owner]=useState(currentOwner);
  const [initial]=useState(()=>stateKey&&v.kind==='function'?readMind().plots?.find(p=>p.id===stateKey):null);
  const [a,setA]=useState(initial?.a??1);
  const [failed,setFailed]=useState(false);
  const [overlay,setOverlay]=useState(initial?.overlay||'curve');
  function save(value,mode){
    if(!stateKey||owner!==currentOwner())return;
    try{updateMind(s=>{
      s.plots=[{id:stateKey,time:Date.now(),a:value,overlay:mode},...(s.plots||[]).filter(p=>p.id!==stateKey)].slice(0,30);
    });}catch{/* Controls still work with storage disabled. */}
  }
  const graph=v.kind==='function';
  useEffect(()=>{
    const chart=charts.init(ref.current,null,{renderer:'svg'});
    instance.current=chart;
    const observer=new ResizeObserver(()=>chart.resize());
    observer.observe(ref.current);
    return ()=>{observer.disconnect();chart.dispose();instance.current=null;};
  },[]);
  useEffect(()=>{
    const chart=instance.current;
    let active=true;
    async function draw(){
      const series=graph?await calculate('sample',v.functions,a,-20,20,overlay):null;
      if(!active)return;
      if(graph&&!series){setFailed(true);return;}
      const base=graph?{series,xAxis:{type:'value'},yAxis:{type:'value',min:-20,max:20},dataZoom:[
        {type:'inside',xAxisIndex:0,start:25,end:75},{type:'slider',xAxisIndex:0,height:16,bottom:5},
        {type:'inside',yAxisIndex:0}]}:options(v);
      chart.setOption({animation:false,textStyle:{color:'#485462'},legend:{type:'scroll',top:0},
        tooltip:{trigger:graph?'axis':'item',renderMode:'richText',confine:true,valueFormatter:n=>typeof n==='number'?Number(n.toPrecision(6)):n},
        grid:{left:8,right:18,top:50,bottom:40,containLabel:true},...base},{notMerge:true,lazyUpdate:true});
    }
    draw().catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[v,graph,a,overlay]);
  return <figure><strong>{v.title}</strong>
    <div className="learn-plot" ref={ref} hidden={failed} role="img" aria-label={v.title}/>
    {failed?'This plot is unavailable.':graph?<><small>Calculated sample · x and y · pinch to zoom, drag to pan. Markers approximate crossings only.</small>
      <div className="choice-field">Show <Selection label={'Show'} value={overlay} onChange={nextValue=>{setOverlay(nextValue);save(a,nextValue);}}
        options={[{value:'curve',label:'Curve'},{value:'slope',label:'Slope (approx.)'},{value:'area',label:'Integral from 0 (approx.)'}]}/></div>
      {v.functions.some(f=>/\ba\b/.test(f))&&<label>a = {a}<input type="range" min="-8" max="8" step=".25" value={a} onChange={e=>setA(+e.target.value)} onBlur={e=>save(+e.target.value,overlay)} onPointerUp={e=>save(+e.currentTarget.value,overlay)}/></label>}</>:
      v.local?<small>Calculated from the current inputs</small>:v.kind==='diagram'?<small>Conceptual illustration from this explanation</small>:<small>{v.x} · {v.unit} · {v.type==='histogram'?'Count by bin start · ':''}Source — your question</small>}
  </figure>;
}
