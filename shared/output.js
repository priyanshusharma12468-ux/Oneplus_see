import {z} from 'zod';
import {detectIntent,intents} from './search.js';
import {url} from './interfaces.js';
import {checkedVisual} from './visual.js';

const title=z.string().trim().min(1).max(100);
const text=z.string().trim().min(1).max(480);
const pair=z.tuple([title,text]);
const list=z.object({
  kind:z.enum(['facts','specs','timeline','steps','checklist','prosCons','flashcards']),
  title,items:z.array(pair).min(1).max(10)
}).strict();
const table=z.object({kind:z.literal('table'),title,columns:z.array(title).min(2).max(6),
  rows:z.array(z.array(text).max(6)).min(1).max(20)
}).strict().refine(t=>t.rows.every(r=>r.length===t.columns.length));
const note=z.object({kind:z.enum(['takeaway','estimate','uncertain','recommendation','explanation']),title,text}).strict();
const media=z.object({kind:z.literal('photo'),title}).strict();
const coordinate=z.number().int().min(0).max(1000);
const regions=z.object({kind:z.literal('regions'),title,objects:z.array(z.object({
  label:title,description:text,box:z.tuple([coordinate,coordinate,coordinate,coordinate])
    .refine(([top,left,bottom,right])=>bottom>top&&right>left)
}).strict()).min(2).max(6)}).strict().refine(({objects}) =>
  new Set(objects.map(o=>o.box.join(','))).size===objects.length);

export function focusedObject(output,index){
  if(!Number.isInteger(index)||index<0||index>5)return null;
  return readOutput(output,'Identify this',true)?.blocks.find(b=>b.kind==='regions')?.objects[index] || null;
}
const block=z.union([list,table,note,media,regions]);
export const regionGuide=' For multiple clearly visible objects in the first photo only, optionally include output:{intent:"recognition",depth:"standard",blocks:[{kind:"regions",title:"Objects",objects:[{label,description,box:[top,left,bottom,right]}]}]}. Use 2-6 distinct grounded detections with integer image coordinates normalized 0 to 1000. Omit if unsure.';
const depth=z.enum(['quick','standard','detailed']);
const intent=z.enum([...intents,'history','travel','recognition','recommendation','instructions','simulation']);
const action=z.enum(['Simplify','Show an example','Step by step','Technical explanation','Another method','Compare alternatives','Verify this','Create an interactive tool']);
const envelope=z.object({
  depth:depth.optional(),intent:intent.optional(),blocks:z.array(z.unknown()).max(5).optional(),
  actions:z.array(action).max(3).optional()
}).strict();

export const outputEnvelope=envelope.extend({version:z.literal(1)});
function infer(question){
  if(/\bsimulation\b/i.test(question))return 'simulation';
  if(/\breceipt\b/i.test(question))return 'data';
  if(/\bidentify\b/i.test(question))return 'recognition';
  if(/\bcalculator\b/i.test(question))return 'math';
  if(/\b(history of|historical)\b/i.test(question))return 'history';
  if(/\b(travel|itinerary)\b/i.test(question))return 'travel';
  if(/\bhow to\b/i.test(question))return 'instructions';
  return detectIntent(question);
}

export function concise(question){
  return /\b(?:only(?!\s+(?:if|when|after|using)\b)|just the answer|briefly|one sentence|no explanation|short answer)\b/i.test(question)
    || ['definition','specification'].includes(detectIntent(question))&&!/\b(explain|detailed|compare|chart|diagram|examples?)\b/i.test(question);
}

// The enclosing message/scan owns the ID and primary text. Never take either from a model plan.
export function planOutput(question,raw,{photo=false,style}={}){
  const parsed=envelope.safeParse(raw);
  const p=parsed.success?parsed.data:{};
  const kind=p.intent||infer(question);
  const level=concise(question)?'quick':/\b(in detail|in depth|step by step)\b/i.test(question)?'detailed':
    p.depth||(style==='technical'?'detailed':kind==='fact'&&question.length<75?'quick':'standard');
  const blocks=[];
  let visual=false;
  if(level!=='quick')for(const item of p.blocks||[]){
    if(!item||typeof item!=='object'||typeof item.kind!=='string')continue;
    const valid=block.safeParse(item);
    if(valid.success){
      if(item.kind==='regions' && blocks.some(b=>b.kind==='regions'))continue;
      if(['photo','regions'].includes(item.kind)&&!photo)continue;
      const content=JSON.stringify(valid.data);
      if(/(?:https?:|javascript:|data:|<script)/i.test(content))continue;
      const amounts=content.match(/(?:[$€£₹]|USD|INR)\s*[\d,.]+|[\d,.]+\s*(?:USD|INR|stars?\b|out of 5)/gi)||[];
      if(amounts.some(value=>!question.includes(value)))continue;
      blocks.push(valid.data);
    }else if(!visual){
      const plot=checkedVisual(item,question);
      if(plot&&!/(?:https?:|javascript:|<script)/i.test(JSON.stringify(plot))){blocks.push(plot);visual=true;}
    }
  }
  const output={version:1,intent:kind,depth:level,blocks,actions:[...new Set(p.actions||[])]};
  return JSON.stringify(output).length<=12000?output:{...output,blocks:[]};
}

export function readOutput(raw,question,photo=false){
  if(!outputEnvelope.safeParse(raw).success)return null;
  const {version,...spec}=raw;
  if(version!==1)return null;
  return planOutput(question,spec,{photo});
}

export function evidence(sources){
  if(!Array.isArray(sources))return [];
  return sources.filter(s=>s?.origin==='retrieved' && url.safeParse(s.url).success).slice(0,5).map(s=>({
    url:s.url,origin:'retrieved',title:typeof s.title==='string'?s.title.slice(0,150):new URL(s.url).hostname,
    support:Array.isArray(s.support)?s.support.filter(v=>typeof v==='string').slice(0,2).map(v=>v.slice(0,240)):[]
  }));
}

export function outputGuide(question){
  if(concise(question))return ' Give only the requested answer. No extra blocks, search suggestions or tools.';
  return ' Keep the primary answer self-contained and first. Then optionally include JSON field output: {intent,depth:"quick"|"standard"|"detailed",blocks:[],actions:[]}. Use intent from '+intent.options.join(', ')+'. Match depth to scope and preferences. Use quick with no blocks for simple requests. Add only useful, non-repetitive blocks (max 5) in reading order. Each needs title and kind. facts/specs/timeline/steps/checklist/prosCons/flashcards use items:[[label,description]]. table uses columns:string[],rows:string[][]. takeaway/estimate/uncertain/recommendation/explanation use text. diagram uses nodes:string[],edges:[[zeroBasedIndex,zeroBasedIndex]] for processes, architecture and relationships. function uses functions:["x^2+a"] only for requested graphs. chart uses type (bar,line,area,pie,doughnut,scatter,radar), x, unit, labels:string[], series:[{name,values:number[]}], only exact user-supplied numbers with matching units. photo only for an attached picture. No URLs, markup, invented prices, measurements or ratings in blocks. Keep citations in grounding metadata. Use fenced code with language and optional filename in primary text. Select up to 3 actions from '+action.options.join(', ')+'.';
}
