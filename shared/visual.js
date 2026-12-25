import {z} from 'zod';
const short=z.string().trim().min(1).max(160);
const point=z.number().finite().min(-1e12).max(1e12);
const series=z.object({name:short, values:z.array(point).min(1).max(120)}).strict();
const visual=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('function'),functions:z.array(short).min(1).max(4),title:short}).strict(),
  z.object({kind:z.literal('diagram'),title:short,nodes:z.array(short).min(2).max(14),edges:z.array(z.tuple([z.number().int().nonnegative(),z.number().int().nonnegative()])).max(24)}).strict(),
  z.object({kind:z.literal('chart'),title:short,type:z.enum(['bar','line','area','pie','doughnut','scatter','histogram','boxplot','radar']),x:short,unit:short,
    labels:z.array(short).max(120),series:z.array(series).min(1).max(5)}).strict(),
]);
function supplied(text,n){
  return (text.match(/-?\d+(?:\.\d+)?/g)||[]).some(v=>Number(v)===n);
}
export function checkedVisual(raw,q){
  const v=visual.safeParse(raw);
  if(!v.success)return null;
  const data=v.data;
  if(data.kind==='diagram' && data.edges.flat().some(i=>i>=data.nodes.length))return null;
  if(data.kind==='chart'){
    const {type,labels,series}=data;
    const values=(q.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number);
    for(const n of series.flatMap(s=>s.values)){
      const idx=values.indexOf(n);
      if(idx<0)return null;
      values.splice(idx,1);
    }
    if(!['histogram','boxplot'].includes(type)&&series.some(s=>s.values.length!==labels.length))return null;
    if(type==='scatter'&&labels.some(l=>!Number.isFinite(+l)||!supplied(q,+l)))return null;
    if(['pie','doughnut'].includes(type)&&(series.length!==1||series[0].values.some(n=>n<0)||!series[0].values.some(Boolean)))return null;
    if(type==='radar'&&series.some(s=>s.values.some(n=>n<0||n>100)))return null;
  }
  return data;
}
